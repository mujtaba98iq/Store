using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using Data;
using Data.Carts;
using Data.Categories;
using Data.Coupons;
using Data.Inventories;
using Data.Orders;
using Data.Payments;
using Data.ProductImages;
using Data.ProductVariants;
using Data.Products;
using Data.Reviews;
using Data.Shipments;
using Data.Users;
using Data.Wishlists;
using Domain.Categories;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RestApi.Categories.Controllers;
using RestApi.Setup;

namespace RestApi.Test;

/// <summary>
/// How much one list request can pull out of the database. EF's in-memory provider
/// stands in for PostgreSQL, so what is counted is the rows the query lets through.
/// </summary>
public sealed class PageSizeLimitTests : IAsyncLifetime
{
    private const int Rows = 250;

    private readonly CapturedLog log = new();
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
        builder.Logging.AddProvider(log);
        builder.AddAuth();
        builder.AddApiPipeline();
        builder.AddCategoriesModule();
        builder.Services.AddDbContext<ApplicationDbContext>(options => options.UseInMemoryDatabase(database));
        builder.Services.AddScoped<ICategoriesRepository, CategoriesRepository>();
        builder.Services.AddControllers().AddApplicationPart(typeof(CategoriesController).Assembly);

        app = builder.Build();
        app.UseApiPipeline();
        app.MapControllers();

        using (var scope = app.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            context.Categories.AddRange(Enumerable.Range(1, Rows)
                .Select(number => new Category { Name = $"Category {number}", CreatedById = "1" }));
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

    private async Task<(int Returned, int Total)> List(string query)
    {
        using var response = await client.GetAsync($"/api/Categories?{query}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return (body.RootElement.GetProperty("data").GetArrayLength(),
            body.RootElement.GetProperty("totalCount").GetInt32());
    }

    private IEnumerable<string> ClampLines() => log.Lines.Where(line => line.Contains("clamped"));

    [Theory]
    [InlineData(100000, 200)]
    [InlineData(int.MaxValue, 200)]
    [InlineData(201, 200)]
    [InlineData(200, 200)]
    [InlineData(0, 10)]
    [InlineData(-1, 10)]
    public async Task Returns_no_more_than_two_hundred_rows(int pageSize, int returned) =>
        Assert.Equal((returned, Rows), await List($"pageSize={pageSize}"));

    [Fact]
    public async Task Carries_on_from_the_two_hundredth_row_on_the_next_page() =>
        Assert.Equal((Rows - 200, Rows), await List("page=2&pageSize=100000"));

    [Theory]
    [InlineData("page=2147483647")]
    [InlineData("page=2147483647&pageSize=2147483647")]
    [InlineData("page=429496731")]
    public async Task Returns_nothing_for_a_page_far_past_the_end(string query) =>
        Assert.Equal((0, Rows), await List(query));

    [Fact]
    public async Task Logs_one_line_for_a_size_it_cut_down_and_none_otherwise()
    {
        await List("pageSize=200");
        await List("pageSize=0");
        Assert.Empty(ClampLines());

        await List("pageSize=201&name=Category");

        Assert.Equal("Page size 201 clamped to 200", Assert.Single(ClampLines()));
    }

    /// <summary>
    /// The endpoint above is one of thirteen. Each repository pages its own query, so
    /// each is asked for more than the limit here, and then for the one row left over on the
    /// second page.
    /// </summary>
    [Theory]
    [MemberData(nameof(Repositories))]
    public async Task Is_cut_down_by_every_repository(
        string name, Type entity, Func<ApplicationDbContext, int, int, Task<int>> ask)
    {
        using var context = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

        for (var row = 0; row < 201; row++)
        {
            context.Add(Filled(context, entity));
        }

        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        var first = await ask(context, 1, int.MaxValue);
        Assert.True(first == 200, $"{name}: {first} rows on page 1");

        // Cutting the size without skipping would serve the first 200 again.
        var second = await ask(context, 2, 200);
        Assert.True(second == 1, $"{name}: {second} rows on page 2");
    }

    public static TheoryData<string, Type, Func<ApplicationDbContext, int, int, Task<int>>> Repositories()
    {
        var data = new TheoryData<string, Type, Func<ApplicationDbContext, int, int, Task<int>>>();

        void Add<TEntity>(string name, Func<ApplicationDbContext, int, int, Task<List<TEntity>>> ask) =>
            data.Add(name, typeof(TEntity), async (context, page, size) => (await ask(context, page, size)).Count);

        Add("carts", (db, page, size) => new CartsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("categories", (db, page, size) => new CategoriesRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("coupons", (db, page, size) => new CouponsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("inventories", (db, page, size) => new InventoriesRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("orders", (db, page, size) => new OrdersRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("payments", (db, page, size) => new PaymentsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("product images", (db, page, size) => new ProductImagesRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("products", (db, page, size) => new ProductsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("product variants", (db, page, size) => new ProductVariantsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("reviews", (db, page, size) => new ReviewsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("shipments", (db, page, size) => new ShipmentsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("users", (db, page, size) => new UsersRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        Add("wishlist", (db, page, size) => new WishlistItemsRepository(db).FindByFilters(new() { Page = page, PageSize = size }));
        return data;
    }

    /// <summary>
    /// A row with only what it takes to be saved and found again: its strings, and the
    /// parents it cannot be without, which the queries join on.
    /// </summary>
    private static object Filled(ApplicationDbContext context, Type type)
    {
        var row = Activator.CreateInstance(type)!;

        foreach (var property in type.GetProperties().Where(p => p.PropertyType == typeof(string) && p.CanWrite))
        {
            property.SetValue(row, "x");
        }

        foreach (var navigation in context.Model.FindEntityType(type)!.GetNavigations()
                     .Where(n => n.IsOnDependent && n.ForeignKey.IsRequired))
        {
            navigation.PropertyInfo!.SetValue(row, Filled(context, navigation.TargetEntityType.ClrType));
        }

        return row;
    }

    private sealed class CapturedLog : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = new();

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) => Lines.Enqueue(formatter(state, exception));

        public void Dispose()
        {
        }
    }
}
