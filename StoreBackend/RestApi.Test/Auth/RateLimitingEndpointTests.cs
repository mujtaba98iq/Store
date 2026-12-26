using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using RestApi.Auth.Controllers;
using RestApi.Setup;

namespace RestApi.Test.Auth;

/// <summary>
/// Who the limiters count, and what they answer. The pipeline and its services come from
/// the methods Program.cs calls, so these fail if a step there is dropped or moved. The
/// one addition is in front of it and stands in for the socket: the test server has no
/// peer address of its own.
/// </summary>
public sealed class RateLimitingEndpointTests : IAsyncDisposable
{
    private const string Proxy = "10.0.0.2";
    private const string Client = "203.0.113.5";
    private const string PeerHeader = "X-Test-Peer";
    private const string Username = "user@example.com";
    private const string Password = "secret123";
    private const string TooMany = """{"message":"Too many requests. Please try again later."}""";

    private readonly LogoutEndpointTests.InMemoryUsers users = new();
    private readonly CapturedLog log = new();
    private WebApplication? app;
    private HttpClient client = null!;

    private async Task Start(params (string Key, string? Value)[] settings)
    {
        users.Add(Username, BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4));

        var builder = NewBuilder(settings);
        builder.WebHost.UseTestServer();
        builder.Logging.AddProvider(log);
        builder.AddAuth();
        builder.AddApiPipeline();
        builder.Services.AddSingleton<IUsersRepository>(users);
        builder.Services.AddControllers().AddApplicationPart(typeof(AuthController).Assembly);

        app = builder.Build();
        app.Use((context, next) =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse(context.Request.Headers[PeerHeader].ToString());
            return next(context);
        });
        app.UseApiPipeline();
        app.MapControllers();
        app.MapGet("/probe", (HttpContext context) => $"{context.Request.Scheme} {context.Connection.RemoteIpAddress}");

        await app.StartAsync();
        client = app.GetTestClient();
    }

    private Task StartBehindProxy() => Start(($"{ForwardedHeadersSetup.KnownProxiesKey}:0", Proxy));

    private static WebApplicationBuilder NewBuilder((string Key, string? Value)[] settings)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });

        // Drops the appsettings files that come along with the RestApi reference.
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>(
            settings.Select(setting => KeyValuePair.Create(setting.Key, setting.Value)))
        {
            ["Jwt:SecretKey"] = "test-only-signing-key-0123456789abcdef",
            ["Jwt:Issuer"] = "test-issuer",
            ["Jwt:Audience"] = "test-audience",
        });
        return builder;
    }

    public async ValueTask DisposeAsync()
    {
        client?.Dispose();

        if (app is not null)
        {
            await app.DisposeAsync();
        }
    }

    private async Task<HttpResponseMessage> Send(HttpRequestMessage request, string peer, string? forwardedFor)
    {
        request.Headers.Add(PeerHeader, peer);

        if (forwardedFor is not null)
        {
            request.Headers.Add("X-Forwarded-For", forwardedFor);
        }

        return await client.SendAsync(request);
    }

    private Task<HttpResponseMessage> Post(string action, object body, string peer, string? forwardedFor) =>
        Send(
            new HttpRequestMessage(HttpMethod.Post, $"/api/Auth/{action}") { Content = JsonContent.Create(body) },
            peer,
            forwardedFor);

    // Refresh with a made-up token: it has no per-username limit, so only the address counts.
    private async Task<HttpStatusCode> Refresh(string peer, string? forwardedFor = null) =>
        (await Post("refresh", new { email = Username, refreshToken = "made-up-token" }, peer, forwardedFor))
        .StatusCode;

    private Task<HttpResponseMessage> Login(string username, string password, string peer = Client) =>
        Post("login", new { username, password }, peer, null);

    /// <summary>Uses up one address's refresh budget. The argument gives each call its X-Forwarded-For.</summary>
    private async Task Exhaust(string peer, Func<int, string?>? forwardedFor = null)
    {
        for (var call = 1; call <= RateLimitingSetup.RefreshPermitsPerIp; call++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await Refresh(peer, forwardedFor?.Invoke(call)));
        }

        Assert.Equal(
            HttpStatusCode.TooManyRequests,
            await Refresh(peer, forwardedFor?.Invoke(RateLimitingSetup.RefreshPermitsPerIp + 1)));
    }

    [Fact]
    public async Task Counts_the_forwarded_address_behind_the_trusted_proxy()
    {
        await StartBehindProxy();

        await Exhaust(Proxy, _ => Client);

        // The window that filled is the client's own, not the proxy's.
        Assert.Equal(HttpStatusCode.TooManyRequests, await Refresh(Client));
        Assert.Equal(HttpStatusCode.Unauthorized, await Refresh(Proxy));
    }

    [Fact]
    public async Task Gives_each_client_behind_the_proxy_its_own_window()
    {
        await StartBehindProxy();

        await Exhaust(Proxy, _ => Client);

        Assert.Equal(HttpStatusCode.Unauthorized, await Refresh(Proxy, "203.0.113.6"));
    }

    [Fact]
    public async Task Reads_only_the_entry_the_proxy_appended()
    {
        await StartBehindProxy();

        await Exhaust(Proxy, call => $"198.51.100.{call}, {Client}");

        Assert.Equal(HttpStatusCode.TooManyRequests, await Refresh(Client));
    }

    [Fact]
    public async Task Goes_back_one_hop_only_even_when_that_hop_is_the_proxy_address()
    {
        await StartBehindProxy();

        await Exhaust(Proxy, call => $"198.51.100.{call}, {Proxy}");
    }

    [Fact]
    public async Task Counts_the_proxy_itself_when_it_names_nobody()
    {
        await StartBehindProxy();

        await Exhaust(Proxy);

        Assert.Equal(HttpStatusCode.Unauthorized, await Refresh(Proxy, Client));
    }

    [Theory]
    [InlineData("198.51.100.7")]
    [InlineData("127.0.0.1")]
    [InlineData("::1")]
    public async Task Ignores_the_header_from_anyone_but_the_proxy(string peer)
    {
        await StartBehindProxy();

        await Exhaust(peer, call => $"203.0.113.{call}");
    }

    [Theory]
    [InlineData(Proxy)]
    [InlineData("127.0.0.1")]
    [InlineData("::1")]
    public async Task Ignores_the_header_when_no_proxy_is_configured(string peer)
    {
        await Start();

        await Exhaust(peer, call => $"203.0.113.{call}");
    }

    [Theory]
    [InlineData(Proxy, "https 203.0.113.5")]
    [InlineData("::ffff:10.0.0.2", "https 203.0.113.5")]
    [InlineData("198.51.100.7", "http 198.51.100.7")]
    public async Task Takes_address_and_scheme_from_the_proxy_alone(string peer, string expected)
    {
        await StartBehindProxy();
        var request = new HttpRequestMessage(HttpMethod.Get, "/probe");
        request.Headers.Add("X-Forwarded-Proto", "https");

        using var response = await Send(request, peer, Client);

        Assert.Equal(expected, await response.Content.ReadAsStringAsync());
    }

    // The redirect has to see the scheme the proxy reports, not the plain HTTP of its own hop.
    [Theory]
    [InlineData(Proxy, HttpStatusCode.OK)]
    [InlineData("198.51.100.7", HttpStatusCode.TemporaryRedirect)]
    public async Task Redirects_to_https_unless_the_proxy_says_it_already_is(string peer, HttpStatusCode expected)
    {
        await Start(($"{ForwardedHeadersSetup.KnownProxiesKey}:0", Proxy), ("https_port", "443"));
        var request = new HttpRequestMessage(HttpMethod.Get, "/probe");
        request.Headers.Add("X-Forwarded-Proto", "https");

        using var response = await Send(request, peer, null);

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData("10.0.0.2")]
    [InlineData(" 10.0.0.2 ")]
    [InlineData("::ffff:10.0.0.2")]
    public async Task Trusts_an_entry_whichever_way_the_socket_reports_that_address(string entry)
    {
        await Start(($"{ForwardedHeadersSetup.KnownProxiesKey}:0", entry));

        foreach (var peer in new[] { Proxy, "::ffff:10.0.0.2" })
        {
            using var response = await Send(new HttpRequestMessage(HttpMethod.Get, "/probe"), peer, Client);

            Assert.Equal($"http {Client}", await response.Content.ReadAsStringAsync());
        }
    }

    [Theory]
    [InlineData("nginx")]
    [InlineData("010.0.0.2")]
    [InlineData("0x0a.0.0.2")]
    [InlineData("::ffff:010.0.0.2")]
    [InlineData("10.0.0.0/8")]
    [InlineData("10.2")]
    [InlineData("")]
    public void Stops_the_start_up_on_an_entry_that_is_not_an_address(string entry)
    {
        var builder = NewBuilder([($"{ForwardedHeadersSetup.KnownProxiesKey}:0", entry)]);

        var thrown = Assert.Throws<InvalidOperationException>(() => builder.AddTrustedProxies());

        Assert.Contains("'ForwardedHeaders:KnownProxies:0'", thrown.Message);
    }

    [Fact]
    public void Stops_the_start_up_on_a_single_value_in_place_of_the_list()
    {
        var builder = NewBuilder([(ForwardedHeadersSetup.KnownProxiesKey, Proxy)]);

        var thrown = Assert.Throws<InvalidOperationException>(() => builder.AddTrustedProxies());

        Assert.Contains("'ForwardedHeaders:KnownProxies:0'", thrown.Message);
    }

    [Fact]
    public async Task Refuses_an_address_over_its_limit_with_a_wait_and_a_neutral_message()
    {
        await StartBehindProxy();
        await Exhaust(Proxy, _ => Client);

        using var response = await Post("refresh", new { email = Username, refreshToken = "made-up-token" }, Proxy, Client);

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal(TimeSpan.FromMinutes(1), response.Headers.RetryAfter?.Delta);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(TooMany, await response.Content.ReadAsStringAsync());
        Assert.Contains(log.Lines, line => line == $"Rate limit reached on /api/Auth/refresh by {Client}");
    }

    [Fact]
    public async Task Refuses_an_address_after_ten_sign_ins_and_still_renews_its_sessions()
    {
        await Start();

        for (var call = 1; call <= 10; call++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login($"nobody{call}", Password)).StatusCode);
        }

        // A name not tried before, so only the address can be what refuses it.
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Login(Username, Password)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await Refresh(Client));
    }

    [Fact]
    public async Task Allows_thirty_renewals_from_an_address_without_touching_its_sign_ins()
    {
        await Start();

        // The number written out, so that changing the allowance is a deliberate act.
        for (var call = 1; call <= 30; call++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await Refresh(Client));
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, await Refresh(Client));

        Assert.Equal(HttpStatusCode.OK, (await Login(Username, Password)).StatusCode);
    }

    [Theory]
    [InlineData(Username)]
    [InlineData("nobody@store.iq")]
    public async Task Refuses_a_username_after_five_attempts_from_any_addresses(string username)
    {
        await Start();

        for (var call = 1; call <= RateLimitingSetup.LoginPermitsPerUsername; call++)
        {
            var attempt = await Login(username, "not-the-password", $"203.0.113.{call}");
            Assert.Equal(HttpStatusCode.Unauthorized, attempt.StatusCode);
        }

        // The right password, from an address never seen: still refused, and not signed in.
        using var response = await Login(username, Password, "198.51.100.1");

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal(TimeSpan.FromMinutes(15), response.Headers.RetryAfter?.Delta);
        Assert.Equal(TooMany, await response.Content.ReadAsStringAsync());
        Assert.Equal(0, users.Writes);
        Assert.DoesNotContain(log.Lines, line => line.Contains(username));
    }

    [Fact]
    public async Task Counts_a_name_however_it_is_cased_or_padded_and_no_other_name()
    {
        await Start();
        string[] variants = [Username, "USER@EXAMPLE.COM", " User@example.com", "user@Example.COM ", Username];

        foreach (var variant in variants)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login(variant, "not-the-password")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await Login(Username, Password)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login("another@store.iq", Password)).StatusCode);
    }

    [Fact]
    public async Task Does_not_count_a_request_the_validator_turns_down_against_the_name()
    {
        await Start();

        for (var call = 1; call <= RateLimitingSetup.LoginPermitsPerUsername; call++)
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await Login(Username, "short")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.OK, (await Login(Username, Password)).StatusCode);
    }

    [Fact]
    public async Task Does_not_limit_refresh_by_username()
    {
        await Start();

        for (var call = 1; call <= RateLimitingSetup.LoginPermitsPerUsername; call++)
        {
            await Login(Username, "not-the-password");
        }

        // The name is used up for sign-in; its session can still be renewed.
        for (var call = 1; call <= RateLimitingSetup.LoginPermitsPerUsername + 1; call++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await Refresh($"198.51.100.{call}"));
        }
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
