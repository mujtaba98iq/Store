using System.Net;
using System.Net.Http.Headers;
using Domain.Auth;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using RestApi.Setup;

namespace RestApi.Test.Auth;

/// <summary>
/// The real <c>AddAuth</c> registration in front of two bare endpoints, so that what
/// issues a token and what validates it are both the application's own. No database.
/// </summary>
public sealed class AuthSetupTests : IAsyncLifetime
{
    private const string SecretKey = "test-only-signing-key-0123456789abcdef";
    private const string Issuer = "test-issuer";
    private const string Audience = "test-audience";

    private WebApplication app = null!;
    private HttpClient client = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });

        // Drops the appsettings files that come along with the RestApi reference.
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:SecretKey"] = SecretKey,
            ["Jwt:Issuer"] = Issuer,
            ["Jwt:Audience"] = Audience,
        });
        builder.WebHost.UseTestServer();
        builder.AddAuth();
        builder.Services.AddAuthorization();

        app = builder.Build();
        app.UseAuthentication();
        app.UseAuthorization();
        app.MapGet("/signed-in", () => "ok").RequireAuthorization();
        app.MapGet("/admin", () => "ok").RequireAuthorization(policy => policy.RequireRole("Admin"));

        await app.StartAsync();
        client = app.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        client.Dispose();
        await app.DisposeAsync();
    }

    private string Issue(string role) =>
        app.Services.GetRequiredService<IJwtTokenGenerator>().GenerateToken("user-id-1", "hussen.iq", role);

    private static string Forge(
        string secretKey = SecretKey,
        string issuer = Issuer,
        string audience = Audience,
        int issuedMinutesAgo = 0)
    {
        var settings = new JwtSettings { SecretKey = secretKey, Issuer = issuer, Audience = audience };
        var clock = new ShiftedClock(TimeSpan.FromMinutes(-issuedMinutesAgo));

        return new JwtTokenGenerator(Options.Create(settings), clock)
            .GenerateToken("user-id-1", "hussen.iq", "Admin");
    }

    private async Task<HttpStatusCode> Get(string path, string? token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }

    [Fact]
    public async Task Accepts_a_token_from_the_registered_generator() =>
        Assert.Equal(HttpStatusCode.OK, await Get("/signed-in", Issue("User")));

    [Fact]
    public async Task Refuses_a_request_without_a_token() =>
        Assert.Equal(HttpStatusCode.Unauthorized, await Get("/signed-in", null));

    [Theory]
    [InlineData("Admin", HttpStatusCode.OK)]
    [InlineData("User", HttpStatusCode.Forbidden)]
    public async Task Reads_the_role_from_the_token(string role, HttpStatusCode expected) =>
        Assert.Equal(expected, await Get("/admin", Issue(role)));

    [Fact]
    public async Task Refuses_a_token_signed_with_another_key() =>
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            await Get("/signed-in", Forge(secretKey: "another-test-only-key-0123456789abcdef")));

    [Fact]
    public async Task Refuses_a_token_from_another_issuer() =>
        Assert.Equal(HttpStatusCode.Unauthorized, await Get("/signed-in", Forge(issuer: "someone-else")));

    [Fact]
    public async Task Refuses_a_token_for_another_audience() =>
        Assert.Equal(HttpStatusCode.Unauthorized, await Get("/signed-in", Forge(audience: "someone-else")));

    /// <summary>A 30 minute token, and the 5 minutes of clock skew allowed by default.</summary>
    [Theory]
    [InlineData(33, HttpStatusCode.OK)]
    [InlineData(37, HttpStatusCode.Unauthorized)]
    public async Task Refuses_a_token_once_it_has_expired(int issuedMinutesAgo, HttpStatusCode expected) =>
        Assert.Equal(expected, await Get("/signed-in", Forge(issuedMinutesAgo: issuedMinutesAgo)));

    private sealed class ShiftedClock(TimeSpan offset) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + offset;
    }
}
