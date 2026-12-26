using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using Domain.Auth;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RestApi.Auth.Controllers;
using RestApi.Setup;

namespace RestApi.Test.Configuration;

/// <summary>
/// A missing or weak setting stops the host before it serves anything. Every value
/// here is made up and held in memory: no appsettings file is read.
/// </summary>
public sealed class StartupValidationTests
{
    private const string SecretKey = "test-jwt-signing-key-of-at-least-32-bytes";

    private static Dictionary<string, string?> ValidSettings() => new()
    {
        ["Jwt:SecretKey"] = SecretKey,
        ["Jwt:Issuer"] = "test-issuer",
        ["Jwt:Audience"] = "test-audience",
        ["Cloudinary:CloudName"] = "test-cloud-name",
        ["Cloudinary:ApiKey"] = "test-cloudinary-api-key",
        ["Cloudinary:ApiSecret"] = "test-cloudinary-api-secret",
        ["DB_CONNECTION_STRING"] = "Host=127.0.0.1;Port=1;Database=none;Timeout=3;Password=not-a-real-password",
    };

    [Theory]
    [InlineData("Jwt:SecretKey", "")]
    [InlineData("Jwt:SecretKey", null)]
    [InlineData("Jwt:SecretKey", "   ")]
    // Long enough in bytes, so only the blank check refuses it.
    [InlineData("Jwt:SecretKey", "                                        ")]
    [InlineData("Jwt:Issuer", "")]
    [InlineData("Jwt:Issuer", null)]
    [InlineData("Jwt:Issuer", "   ")]
    [InlineData("Jwt:Audience", "")]
    [InlineData("Jwt:Audience", null)]
    [InlineData("Jwt:Audience", "   ")]
    [InlineData("Cloudinary:CloudName", "")]
    [InlineData("Cloudinary:CloudName", null)]
    [InlineData("Cloudinary:CloudName", "   ")]
    [InlineData("Cloudinary:ApiKey", "")]
    [InlineData("Cloudinary:ApiKey", null)]
    [InlineData("Cloudinary:ApiKey", "   ")]
    [InlineData("Cloudinary:ApiSecret", "")]
    [InlineData("Cloudinary:ApiSecret", null)]
    [InlineData("Cloudinary:ApiSecret", "   ")]
    public async Task A_missing_setting_stops_start_up_and_is_named(string key, string? value)
    {
        var settings = ValidSettings();
        settings[key] = value;
        var log = new CapturedLog();
        await using var app = Build(settings, log);

        var exception = await Assert.ThrowsAsync<OptionsValidationException>(() => app.StartAsync());

        var failure = Assert.Single(exception.Failures);
        Assert.StartsWith(key + " ", failure);
        Assert.Contains(key, log.Text);
        AssertNoValueIn(settings, exception.ToString() + log.Text);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public void A_missing_connection_string_stops_start_up_and_is_named(string? value)
    {
        var settings = ValidSettings();
        settings["DB_CONNECTION_STRING"] = value;

        var exception = Assert.Throws<InvalidOperationException>(() => Build(settings, new CapturedLog()));

        Assert.Equal("DB_CONNECTION_STRING is missing or empty.", exception.Message);
        AssertNoValueIn(settings, exception.ToString());
    }

    public static TheoryData<string> KeysTooShort => new()
    {
        new string('k', 31),
        // Sixteen characters but 31 bytes: fifteen of two bytes and one of one.
        new string('\u00e9', 15) + "k",
    };

    [Theory]
    [MemberData(nameof(KeysTooShort))]
    public async Task A_signing_key_under_32_bytes_is_refused(string key)
    {
        var settings = ValidSettings();
        settings["Jwt:SecretKey"] = key;
        var log = new CapturedLog();
        await using var app = Build(settings, log);

        var exception = await Assert.ThrowsAsync<OptionsValidationException>(() => app.StartAsync());

        Assert.Equal("Jwt:SecretKey is missing or shorter than 32 bytes.", Assert.Single(exception.Failures));
        AssertNoValueIn(settings, exception.ToString() + log.Text);
    }

    public static TheoryData<string> KeysLongEnough => new()
    {
        new string('k', 32),
        // Sixteen characters, 32 bytes.
        new string('\u00e9', 16),
    };

    [Theory]
    [MemberData(nameof(KeysLongEnough))]
    public async Task A_signing_key_of_32_bytes_is_accepted_and_signs(string key)
    {
        var settings = ValidSettings();
        settings["Jwt:SecretKey"] = key;
        await using var app = Build(settings, new CapturedLog());

        await app.StartAsync();

        Assert.Equal(HttpStatusCode.OK, await CallWithToken(app));
    }

    [Fact]
    public async Task Valid_settings_start_the_host_and_serve_a_signed_in_request()
    {
        await using var app = Build(ValidSettings(), new CapturedLog());

        await app.StartAsync();

        Assert.Equal(HttpStatusCode.OK, await CallWithToken(app));
    }

    /// <summary>
    /// The real entry point, which migrates the database before it runs. The refusal
    /// has to come first: with the check gone, this fails on the unreachable database.
    /// </summary>
    [Theory]
    [InlineData("Jwt:SecretKey")]
    [InlineData("Cloudinary:ApiSecret")]
    public void The_application_refuses_bad_settings_before_it_touches_the_database(string key)
    {
        var settings = ValidSettings();
        settings[key] = "";
        // An empty content root, so that no appsettings file is found.
        var contentRoot = Directory.CreateTempSubdirectory("startup-validation-");
        string[] args =
        [
            "--environment=Testing",
            "--contentRoot=" + contentRoot.FullName,
            .. settings.Select(setting => $"--{setting.Key}={setting.Value}"),
        ];
        var main = typeof(AuthController).Assembly.EntryPoint!;

        try
        {
            var thrown = Assert.Throws<TargetInvocationException>(() => main.Invoke(null, [args]));

            var refusal = Assert.IsType<OptionsValidationException>(thrown.InnerException);
            Assert.StartsWith(key + " ", Assert.Single(refusal.Failures));
        }
        finally
        {
            contentRoot.Delete(recursive: true);
        }
    }

    private static WebApplication Build(Dictionary<string, string?> settings, CapturedLog log)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });

        // Drops the appsettings files that come along with the RestApi reference.
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(settings);
        builder.WebHost.UseTestServer();
        builder.Logging.ClearProviders();
        builder.Logging.AddProvider(log);
        builder.AddData();
        builder.AddCloudinary();
        builder.AddAuth();
        builder.Services.AddAuthorization();

        var app = builder.Build();
        app.UseAuthentication();
        app.UseAuthorization();
        app.MapGet("/signed-in", () => "ok").RequireAuthorization();
        return app;
    }

    private static async Task<HttpStatusCode> CallWithToken(WebApplication app)
    {
        var token = app.Services.GetRequiredService<IJwtTokenGenerator>().GenerateToken("1", "someone", "User");
        using var client = app.GetTestClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var response = await client.GetAsync("/signed-in");
        return response.StatusCode;
    }

    private static void AssertNoValueIn(Dictionary<string, string?> settings, string text)
    {
        foreach (var value in settings.Values.Where(value => !string.IsNullOrWhiteSpace(value)))
        {
            Assert.DoesNotContain(value!, text);
        }

        Assert.DoesNotContain("not-a-real-password", text);
    }

    private sealed class CapturedLog : ILoggerProvider, ILogger
    {
        private readonly ConcurrentQueue<string> lines = new();

        public string Text => string.Join('\n', lines);

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            lines.Enqueue(formatter(state, exception) + exception);

        public void Dispose()
        {
        }
    }
}
