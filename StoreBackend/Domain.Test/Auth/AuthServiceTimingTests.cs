using Domain.Auth;
using Domain.Users;
using Microsoft.Extensions.Logging;
using Moq;

namespace Domain.Test.Auth;

/// <summary>
/// BCrypt dominates the time a sign-in or sign-out takes, so the number of
/// verifications, and the cost of the hash each one runs against, is what a caller can
/// measure. Both have to be the same whether or not the account exists.
/// </summary>
public class AuthServiceTimingTests
{
    private const string Username = "hussen.iq";
    private const string Password = "correct horse";
    private const string Token = "current-refresh-token";

    private readonly Mock<IUsersRepository> users = new();
    private readonly RecordingHasher hasher = new();
    private readonly RecordingLogger logger = new();
    private readonly AuthService service;

    private readonly User user = new()
    {
        Id = Guid.NewGuid(),
        Username = Username,
        Role = Roles.User,
        // The lowest work factor BCrypt allows, only to keep the tests quick.
        Password = BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4),
        RefreshTokenHash = BCrypt.Net.BCrypt.HashPassword(Token, workFactor: 4),
    };

    public AuthServiceTimingTests()
    {
        users.Setup(r => r.FindByUsername(Username)).ReturnsAsync(user);
        service = new AuthService(users.Object, Mock.Of<IJwtTokenGenerator>(), hasher, logger, TimeProvider.System);
    }

    private Task<AuthResult> Login(string username, string password) =>
        service.Login(new LoginParams { Username = username, Password = password });

    private Task Logout(string username, string token) =>
        service.Logout(new LogoutParams { Email = username, RefreshToken = token });

    /// <summary>Everything that says how long a BCrypt hash takes: algorithm and work factor.</summary>
    private static string Cost(string hash) => hash[..7];

    private static readonly string AccountPasswordCost = Cost(BCrypt.Net.BCrypt.HashPassword("any"));

    [Fact]
    public async Task An_unknown_name_costs_one_verification_as_dear_as_a_real_one()
    {
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login("nobody", Password));

        var (secret, hash) = Assert.Single(hasher.Verified);
        Assert.Equal(Password, secret);
        Assert.Equal(AccountPasswordCost, Cost(hash));
    }

    [Fact]
    public async Task The_stand_in_hash_is_made_once()
    {
        // The service is scoped, so every request gets a new one: a hash per instance
        // would cost each of them a second BCrypt run.
        var other = new AuthService(users.Object, Mock.Of<IJwtTokenGenerator>(), hasher, logger, TimeProvider.System);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login("nobody", Password));
        await other.Logout(new LogoutParams { Email = "nobody", RefreshToken = Token });

        Assert.Equal(2, hasher.Verified.Count);
        Assert.Single(hasher.Verified.Select(call => call.Hash).Distinct());
    }

    /// <summary>A refresh token hashed at another cost would bring the sign-out difference back.</summary>
    [Fact]
    public async Task The_stand_in_hash_costs_what_a_refresh_token_hash_does()
    {
        await Logout("nobody", Token);

        Assert.Equal(Cost(new BCryptPasswordHasher().Hash("any")), Cost(Assert.Single(hasher.Verified).Hash));
    }

    [Fact]
    public async Task A_wrong_password_costs_one_verification_against_the_account_hash()
    {
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login(Username, "wrong"));

        Assert.Equal(("wrong", user.Password), Assert.Single(hasher.Verified));
    }

    [Fact]
    public async Task An_unknown_name_is_refused_in_the_same_words_as_a_wrong_password()
    {
        var unknown = await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login("nobody", Password));
        var wrong = await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login(Username, "wrong"));

        Assert.Equal("Invalid username or password.", unknown.Message);
        Assert.Equal(unknown.Message, wrong.Message);
        users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);
    }

    [Fact]
    public async Task The_right_password_still_signs_in()
    {
        var result = await Login(Username, Password);

        Assert.NotEmpty(result.RefreshToken);
        Assert.Single(hasher.Verified);
        users.Verify(r => r.Update(user), Times.Once);
    }

    [Theory]
    [InlineData("nobody", Token)] // no such account
    [InlineData(Username, "made-up")] // wrong token
    [InlineData(Username, Token)] // the session's own
    public async Task Every_sign_out_costs_one_verification(string username, string token)
    {
        await Logout(username, token);

        var (secret, hash) = Assert.Single(hasher.Verified);
        Assert.Equal(token, secret);
        Assert.NotEmpty(hash);
    }

    [Fact]
    public async Task Sign_out_with_no_session_costs_as_much_and_saves_nothing()
    {
        user.RefreshTokenHash = string.Empty;

        await Logout(Username, Token);

        Assert.Equal(AccountPasswordCost, Cost(Assert.Single(hasher.Verified).Hash));
        users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);
    }

    [Fact]
    public async Task A_wrong_password_is_logged_by_user_id_and_not_by_name()
    {
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login(Username, "wrong-password"));

        var (level, message) = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, level);
        Assert.Contains(user.Id.ToString(), message);
        Assert.DoesNotContain(Username, message);
        Assert.DoesNotContain("wrong-password", message);
    }

    [Fact]
    public async Task An_unknown_name_is_not_written_to_the_log()
    {
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Login("my-mistyped-secret", Password));

        Assert.DoesNotContain(logger.Entries, entry => entry.Message.Contains("my-mistyped-secret"));
        Assert.DoesNotContain(logger.Entries, entry => entry.Level >= LogLevel.Warning);
    }

    private sealed class RecordingHasher : IPasswordHasher
    {
        private readonly BCryptPasswordHasher real = new();

        public List<(string Secret, string Hash)> Verified { get; } = [];

        public string Hash(string secret) => real.Hash(secret);

        public bool Verify(string secret, string hash)
        {
            Verified.Add((secret, hash));
            return real.Verify(secret, hash);
        }
    }

    private sealed class RecordingLogger : ILogger<AuthService>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Entries.Add((logLevel, formatter(state, exception)));
    }
}
