using System.Net;
using System.Net.Http.Json;
using System.Text;
using Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using RestApi.Auth;
using RestApi.Auth.Controllers;
using RestApi.Setup;

namespace RestApi.Test.Auth;

/// <summary>
/// The real pipeline, controller, validators, auth service and rate limiter. Only the user table
/// is replaced, by one in memory, so these say what is stored as well as what is answered.
/// </summary>
public sealed class LogoutEndpointTests : IAsyncLifetime
{
    private const string Password = "secret123";

    // Shaped like an address because refresh still insists on it (STORE-P0-007-02).
    private const string Username = "user@example.com";
    private const string NeverSignedIn = "new@store.iq";
    private const string Deleted = "gone@store.iq";

    private readonly InMemoryUsers users = new();

    private WebApplication app = null!;
    private HttpClient client = null!;

    public async Task InitializeAsync()
    {
        users.Add(Username, BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4));
        users.Add(NeverSignedIn, "unused");
        users.Add(Deleted, "unused").DeletedAt = DateTime.UtcNow;
        users.Stored(Deleted).RefreshTokenHash = BCrypt.Net.BCrypt.HashPassword("gone-token", workFactor: 4);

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
        builder.Services.AddSingleton<IUsersRepository>(users);
        builder.Services.AddControllers().AddApplicationPart(typeof(AuthController).Assembly);

        app = builder.Build();
        app.UseApiPipeline();
        app.MapControllers();

        await app.StartAsync();
        client = app.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        client.Dispose();
        await app.DisposeAsync();
    }

    private Task<HttpResponseMessage> Logout(string username, string token) =>
        client.PostAsJsonAsync("/api/Auth/logout", new { email = username, refreshToken = token });

    private Task<HttpResponseMessage> Refresh(string token) =>
        client.PostAsJsonAsync("/api/Auth/refresh", new { email = Username, refreshToken = token });

    private Task<HttpResponseMessage> Login(string username = Username) =>
        client.PostAsJsonAsync("/api/Auth/login", new { username, password = Password });

    private async Task<string> SignIn()
    {
        using var response = await Login();
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<LoginResponse>())!.RefreshToken;
    }

    /// <summary>Everything a caller can see, apart from the date.</summary>
    private static async Task<string> Seen(HttpResponseMessage response)
    {
        var headers = response.Headers.Concat(response.Content.Headers)
            .Where(header => header.Key is not "Date")
            .Select(header => $"{header.Key}: {string.Join(',', header.Value)}")
            .Order();

        return $"{(int)response.StatusCode} [{string.Join("; ", headers)}] {await response.Content.ReadAsStringAsync()}";
    }

    [Fact]
    public async Task Ends_the_session_it_is_shown_the_token_of()
    {
        var token = await SignIn();

        Assert.Equal(HttpStatusCode.NoContent, (await Logout(Username, token)).StatusCode);

        Assert.NotNull(users.Stored(Username).RefreshTokenRevokeAt);
        Assert.Empty(users.Stored(Username).RefreshTokenHash);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Refresh(token)).StatusCode);
    }

    [Fact]
    public async Task With_a_wrong_token_leaves_the_session_working()
    {
        var token = await SignIn();
        var writes = users.Writes;

        Assert.Equal(HttpStatusCode.NoContent, (await Logout(Username, "made-up-token")).StatusCode);

        Assert.Equal(writes, users.Writes);
        Assert.Null(users.Stored(Username).RefreshTokenRevokeAt);
        Assert.Equal(HttpStatusCode.OK, (await Refresh(token)).StatusCode);
    }

    [Fact]
    public async Task Answers_every_case_identically()
    {
        var token = await SignIn();

        var match = await Seen(await Logout(Username, token));
        var again = await Seen(await Logout(Username, token));
        var writes = users.Writes;
        var others = new[]
        {
            await Seen(await Logout("nobody@store.iq", token)),
            await Seen(await Logout(NeverSignedIn, token)),
            await Seen(await Logout(Deleted, "gone-token")),
        };

        Assert.Equal("204 [] ", match);
        Assert.All(others.Append(again), seen => Assert.Equal(match, seen));
        Assert.Equal(writes, users.Writes);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("")]
    [InlineData("""{"email":"user@example.com"}""")]
    [InlineData("""{"email":"user@example.com","refreshToken":""}""")]
    [InlineData("""{"email":" ","refreshToken":"token"}""")]
    public async Task Refuses_an_incomplete_request_with_400(string body)
    {
        using var response = await client.PostAsync(
            "/api/Auth/logout", new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(256, 200, HttpStatusCode.NoContent)]
    [InlineData(257, 200, HttpStatusCode.BadRequest)]
    [InlineData(256, 201, HttpStatusCode.BadRequest)]
    public async Task Limits_the_length_of_both_fields(int email, int token, HttpStatusCode expected) =>
        Assert.Equal(expected, (await Logout(new string('a', email), new string('t', token))).StatusCode);

    [Fact]
    public async Task Accepts_a_username_that_is_not_an_email_address() =>
        Assert.Equal(HttpStatusCode.NoContent, (await Logout("hussen.iq", "token")).StatusCode);

    [Fact]
    public async Task Login_answers_an_unknown_name_exactly_as_a_wrong_password()
    {
        async Task<string> Attempt(string username) => await Seen(await client.PostAsJsonAsync(
            "/api/Auth/login", new { username, password = "not-the-password" }));

        var wrongPassword = await Attempt(Username);
        var unknown = await Attempt("nobody@store.iq");
        var deleted = await Attempt(Deleted);

        Assert.StartsWith("401 ", wrongPassword);
        Assert.Contains("\"message\":\"Invalid username or password.\"", wrongPassword);
        Assert.Equal(wrongPassword, unknown);
        Assert.Equal(wrongPassword, deleted);
    }

    [Fact]
    public async Task Allows_five_calls_a_minute_without_touching_the_login_budget()
    {
        for (var call = 1; call <= 5; call++)
        {
            Assert.Equal(HttpStatusCode.NoContent, (await Logout(Username, "token")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await Logout(Username, "token")).StatusCode);

        // The whole sign-in budget is still there. A name each, so that only the
        // address is counted.
        for (var call = 1; call <= RateLimitingSetup.AuthPermitsPerIp; call++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await Login($"nobody{call}")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await Login()).StatusCode);
    }

    /// <summary>
    /// Behaves like the real repository where it matters here: a lookup by name skips
    /// soft-deleted rows and hands out a copy, so only <c>Update</c> changes what is stored.
    /// </summary>
    internal sealed class InMemoryUsers : IUsersRepository
    {
        private readonly Dictionary<Guid, User> rows = [];

        public int Writes { get; private set; }

        public User Add(string username, string passwordHash)
        {
            var user = new User
            {
                Id = Guid.NewGuid(),
                Username = username,
                Password = passwordHash,
                Role = Roles.User,
                RefreshTokenHash = string.Empty,
                CreatedById = "1",
            };
            return rows[user.Id] = user;
        }

        public User Stored(string username) => rows.Values.Single(user => user.Username == username);

        public Task<User?> FindByUsername(string username)
        {
            var user = rows.Values.SingleOrDefault(row => row.Username == username && row.DeletedAt == null);
            return Task.FromResult(user is null ? null : Copy(user));
        }

        public Task<User> Update(User user)
        {
            Writes++;
            rows[user.Id] = Copy(user);
            return Task.FromResult(user);
        }

        private static User Copy(User user) => new()
        {
            Id = user.Id,
            Username = user.Username,
            Password = user.Password,
            Role = user.Role,
            RefreshTokenHash = user.RefreshTokenHash,
            RefreshTokenExpiresAt = user.RefreshTokenExpiresAt,
            RefreshTokenRevokeAt = user.RefreshTokenRevokeAt,
            DeletedAt = user.DeletedAt,
            CreatedById = user.CreatedById,
        };

        public Task<User> Create(User user) => throw new NotSupportedException();

        public Task<User?> FindById(Guid id) => throw new NotSupportedException();

        public Task<List<User>> FindByFilters(UserFilters userFilters) => throw new NotSupportedException();

        public Task<int> GetTotalCountByFilters(UserFilters userFilters) => throw new NotSupportedException();
    }
}
