using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Data;
using Data.Coupons;
using Domain.Auth;
using Domain.Carts;
using Domain.Coupons;
using Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using RestApi.Coupons.Controllers;
using RestApi.Setup;

namespace RestApi.Test.Coupons;

/// <summary>
/// Who may call which coupon route, and how often the customer-facing one may be called.
/// The real pipeline, tokens, controller, service and repository; EF's in-memory provider
/// for the coupons, and a fake for the caller's cart.
/// </summary>
public sealed class CouponAccessTests : IAsyncLifetime
{
    private const string Preview = "/api/Coupons/preview";

    private static readonly Guid CouponId = Guid.NewGuid();

    // Carts by owner. Anyone not listed has none.
    private static readonly Guid Shopper = Guid.NewGuid();
    private static readonly Guid OtherShopper = Guid.NewGuid();
    private static readonly Guid EmptyHanded = Guid.NewGuid();
    private static readonly Guid Staff = Guid.NewGuid();

    private WebApplication app = null!;
    private HttpClient client = null!;

    public async Task InitializeAsync()
    {
        var database = Guid.NewGuid().ToString();
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });

        // Drops the appsettings files that come along with the RestApi reference.
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:SecretKey"] = "test-only-signing-key-0123456789abcdef",
            ["Jwt:Issuer"] = "test-issuer",
            ["Jwt:Audience"] = "test-audience",
        });
        builder.WebHost.UseTestServer();
        builder.AddAuth();
        builder.AddApiPipeline();
        builder.AddCouponsModule();
        builder.Services.AddDbContext<ApplicationDbContext>(options => options.UseInMemoryDatabase(database));
        builder.Services.AddScoped<ICouponsRepository, CouponsRepository>();

        var carts = new Mock<ICartService>();
        foreach (var owner in new[] { Shopper, OtherShopper, Staff })
        {
            carts.Setup(c => c.FindByUserId(owner)).ReturnsAsync(new Cart
            {
                UserId = owner,
                Items = { new CartItem { Quantity = 2, UnitPrice = 21000, CreatedById = "1" } },
            });
        }

        carts.Setup(c => c.FindByUserId(EmptyHanded)).ReturnsAsync(new Cart { UserId = EmptyHanded });
        builder.Services.AddSingleton(carts.Object);
        builder.Services.AddControllers().AddApplicationPart(typeof(CouponsController).Assembly);

        app = builder.Build();
        app.UseApiPipeline();
        app.MapControllers();

        using (var scope = app.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var expired = Coupon("OLD10");
            expired.EndDate = DateTime.UtcNow.AddDays(-1);
            var floor = Coupon("BIG10");
            floor.MinimumOrderAmount = 10000;
            var live = Coupon("SAVE10");
            live.Id = CouponId;
            context.Coupons.AddRange(live, expired, floor);
            await context.SaveChangesAsync();
        }

        await app.StartAsync();
        client = app.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        client.Dispose();
        await app.DisposeAsync();
    }

    private static Coupon Coupon(string code) => new()
    {
        Code = code,
        DiscountType = DiscountType.Percentage,
        DiscountValue = 10,
        StartDate = DateTime.UtcNow.AddDays(-2),
        EndDate = DateTime.UtcNow.AddDays(2),
        CreatedById = "1",
    };

    /// <param name="role">Null sends no token.</param>
    private async Task<HttpResponseMessage> Send(string method, string path, Guid user, string? role, object? body = null)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), path);

        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        if (role is not null)
        {
            var token = app.Services.GetRequiredService<IJwtTokenGenerator>()
                .GenerateToken(user.ToString(), "someone", role);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        return await client.SendAsync(request);
    }

    private Task<HttpResponseMessage> PreviewAs(Guid user, string code = "SAVE10", string? role = Roles.User) =>
        Send("POST", Preview, user, role, new { code });

    /// <summary>The five staff routes, each with what an admin is answered.</summary>
    public static TheoryData<string, string, object?, HttpStatusCode> StaffRoutes => new()
    {
        { "GET", "/api/Coupons", null, HttpStatusCode.OK },
        {
            "POST", "/api/Coupons",
            new { code = "NEW10", discountType = 1, discountValue = 10, startDate = "2026-01-01T00:00:00Z", endDate = "2030-01-01T00:00:00Z" },
            HttpStatusCode.Created
        },
        { "GET", $"/api/Coupons/{CouponId}", null, HttpStatusCode.OK },
        { "GET", "/api/Coupons/code/SAVE10", null, HttpStatusCode.OK },
        // A coupon that is not there: the edit itself needs a real database. The service's
        // own 404 shows that the request got through to it.
        { "PATCH", $"/api/Coupons/{Guid.Empty}", new { isActive = false }, HttpStatusCode.NotFound },
    };

    [Theory]
    [MemberData(nameof(StaffRoutes))]
    public async Task Keeps_a_staff_route_from_a_customer_and_from_nobody_and_opens_it_to_an_admin(
        string method, string path, object? body, HttpStatusCode forAdmin)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(method, path, Shopper, null, body)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(method, path, Shopper, Roles.User, body)).StatusCode);
        Assert.Equal(forAdmin, (await Send(method, path, Staff, Roles.Admin, body)).StatusCode);
    }

    [Theory]
    [InlineData(Roles.User)]
    [InlineData(Roles.Admin)]
    public async Task Quotes_a_valid_code_against_the_callers_cart(string role)
    {
        using var response = await PreviewAs(role == Roles.Admin ? Staff : Shopper, " save10 ", role);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var quote = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(42000, quote.RootElement.GetProperty("subtotal").GetDecimal());
        Assert.Equal(4200, quote.RootElement.GetProperty("discountAmount").GetDecimal());
        Assert.Equal(37800, quote.RootElement.GetProperty("total").GetDecimal());
    }

    [Fact]
    public async Task Refuses_a_preview_without_a_token() =>
        Assert.Equal(HttpStatusCode.Unauthorized, (await PreviewAs(Shopper, role: null)).StatusCode);

    [Theory]
    [InlineData("NOPE", HttpStatusCode.NotFound, "Coupon with code NOPE not found")]
    [InlineData("OLD10", HttpStatusCode.Conflict, "Coupon OLD10 expired on")]
    public async Task Tells_a_customer_why_a_code_does_not_apply(string code, HttpStatusCode status, string message)
    {
        using var response = await PreviewAs(Shopper, code);

        Assert.Equal(status, response.StatusCode);
        Assert.Contains(message, await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("SAVE10", HttpStatusCode.OK, "\"total\":0")]
    [InlineData("BIG10", HttpStatusCode.BadRequest, "requires an order of at least 10000")]
    public async Task Judges_an_empty_cart_by_the_coupons_minimum(string code, HttpStatusCode status, string expected)
    {
        using var response = await PreviewAs(EmptyHanded, code);

        Assert.Equal(status, response.StatusCode);
        Assert.Contains(expected, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Answers_404_to_a_customer_who_has_no_cart()
    {
        using var response = await PreviewAs(Guid.NewGuid());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Contains("Cart for user with ID", await response.Content.ReadAsStringAsync());
    }

    // The limiter comes after authentication and authorization, so a request they turn
    // away is never counted.
    [Fact]
    public async Task Never_answers_429_to_a_caller_without_a_token()
    {
        for (var call = 1; call <= 21; call++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await PreviewAs(Shopper, role: null)).StatusCode);
        }
    }

    // A role the preview does not admit: the staff routes carry no limit that could be seen.
    [Fact]
    public async Task Takes_nothing_from_a_users_allowance_for_requests_it_forbids()
    {
        for (var call = 1; call <= 21; call++)
        {
            Assert.Equal(HttpStatusCode.Forbidden, (await PreviewAs(Shopper, role: "Guest")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.OK, (await PreviewAs(Shopper)).StatusCode);
    }

    [Fact]
    public async Task Stops_a_user_at_the_twenty_first_preview_in_a_minute_and_nobody_else()
    {
        // Guessing: every call a different code, and each counts although it finds nothing.
        for (var call = 1; call <= 20; call++)
        {
            Assert.Equal(HttpStatusCode.NotFound, (await PreviewAs(Shopper, $"GUESS{call}")).StatusCode);
        }

        using var refused = await PreviewAs(Shopper);

        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.Equal(TimeSpan.FromMinutes(1), refused.Headers.RetryAfter?.Delta);
        Assert.Equal(
            """{"message":"Too many requests. Please try again later."}""",
            await refused.Content.ReadAsStringAsync());

        // Same address, another account.
        Assert.Equal(HttpStatusCode.OK, (await PreviewAs(OtherShopper)).StatusCode);
    }
}
