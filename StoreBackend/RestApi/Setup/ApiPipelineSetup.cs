using Microsoft.AspNetCore.Mvc;

namespace RestApi.Setup;

/// <summary>
/// What every request passes through before it reaches an endpoint, and the services
/// those steps need. Kept here rather than in Program.cs so that tests run the same
/// registrations and the same order as the application.
/// </summary>
/// <remarks>
/// Endpoint mappings, migrations and seeding stay in Program.cs: the order of the
/// first does not matter, and the others need the database.
/// </remarks>
public static class ApiPipelineSetup
{
    private const string CorsPolicy = "StoreApiCorsPolicy";

    public static WebApplicationBuilder AddApiPipeline(this WebApplicationBuilder builder)
    {
        builder.AddErrorHandling();
        builder.AddAuthRateLimiting();
        builder.AddTrustedProxies();
        builder.Services.AddAuthorization();
        builder.Services.Configure<MvcOptions>(options => options.Filters.Add<LogClampedPageSizeFilter>());

        builder.Services.AddCors(options =>
        {
            options.AddPolicy(CorsPolicy, policy =>
            {
                policy.WithOrigins("http://localhost:5127", "https://localhost:7130")
                      .AllowAnyMethod()
                      .AllowAnyHeader();
            });
        });

        return builder;
    }

    public static WebApplication UseApiPipeline(this WebApplication app)
    {
        // First, so that everything downstream is inside it and no exception can reach
        // the developer exception page that WebApplication adds in Development - that
        // page renders the stack, the source paths and the request headers, bearer
        // token and all.
        app.UseExceptionHandler();

        // Before anything that reads the client's address or scheme: the HTTPS
        // redirect, the rate limiter and authentication.
        app.UseForwardedHeaders();

        if (!app.Environment.IsDevelopment())
        {
            app.UseHttpsRedirection();
        }

        app.UseCors(CorsPolicy);

        app.UseAuthentication();
        app.UseAuthorization();

        // After the two above: the per-user limits need to know who is calling, and a
        // request that is turned away anyway should not use up anybody's allowance.
        app.UseRateLimiter();

        return app;
    }
}
