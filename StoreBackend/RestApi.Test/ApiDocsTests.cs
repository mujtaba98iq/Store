using System.Net;
using Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using RestApi.Auth.Controllers;
using RestApi.Setup;

namespace RestApi.Test;

/// <summary>
/// Where the OpenAPI document and the Scalar UI can be reached. Registration, pipeline
/// and mapping come from the methods Program.cs calls.
/// </summary>
public class ApiDocsTests
{
    private const string Document = "/openapi/v1.json";

    private static async Task<WebApplication> Start(string environment)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = environment });

        // Drops the appsettings files and user secrets.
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
        builder.AddOpenApiDocs();
        builder.Services.AddSingleton(Mock.Of<IUsersRepository>());
        builder.Services.AddControllers().AddApplicationPart(typeof(AuthController).Assembly);

        var app = builder.Build();
        app.UseApiPipeline();
        app.MapApiDocs();
        app.MapControllers();

        await app.StartAsync();
        return app;
    }

    private static List<string> Routes(WebApplication app) =>
        app.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Select(endpoint => endpoint.RoutePattern.RawText!.TrimStart('/'))
            .ToList();

    [Theory]
    [InlineData("Production")]
    [InlineData("Testing")]
    [InlineData("Prod")]
    public async Task Are_not_there_outside_development_and_staging(string environment)
    {
        await using var app = await Start(environment);
        using var client = app.GetTestClient();

        foreach (var path in new[] { Document, "/scalar", "/scalar/", "/scalar/v1", "/scalar/scalar.js" })
        {
            using var response = await client.GetAsync(path);

            Assert.True(response.StatusCode == HttpStatusCode.NotFound, $"{path}: {(int)response.StatusCode}");
        }

        // Whatever path they might be moved to: the controllers are all there is. The
        // first line keeps the second from passing on an empty list.
        Assert.Contains(Routes(app), route => route.StartsWith("api/Auth/"));
        Assert.All(Routes(app), route => Assert.StartsWith("api/", route));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Staging")]
    public async Task Serve_the_document(string environment)
    {
        await using var app = await Start(environment);
        using var client = app.GetTestClient();

        using var response = await client.GetAsync(Document);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("/api/Auth/login", await response.Content.ReadAsStringAsync());

        // Shows that the route check above does see them when they are mapped.
        Assert.Contains(Routes(app), route => route.StartsWith("openapi/"));
        Assert.Contains(Routes(app), route => route.StartsWith("scalar"));
    }

    [Theory]
    [InlineData("Development", true)]
    [InlineData("Staging", false)]
    public async Task Serve_the_UI_keeping_the_token_between_visits_in_development_only(
        string environment, bool keepsToken)
    {
        await using var app = await Start(environment);
        using var client = app.GetTestClient();

        using var response = await client.GetAsync("/scalar/");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await response.Content.ReadAsStringAsync();
        Assert.Equal(keepsToken, page.Contains("\"persistAuth\":true"));
        Assert.Contains("\"preferredSecurityScheme\":[\"Bearer\"]", page);
    }
}
