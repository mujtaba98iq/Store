using Domain.Auth;
using Domain.Users;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Domain.Test.Auth;

/// <summary>
/// What refresh does today, branch by branch: which message, how many BCrypt
/// verifications, and whether anything is written.
/// </summary>
public class AuthServiceRefreshTests
{
    private const string Username = "hussen.iq";
    private const string Token = "current-refresh-token";

    private readonly Mock<IUsersRepository> users = new();
    private readonly Mock<IPasswordHasher> hasher = new();
    private readonly AuthService service;

    // A live session: not revoked, not expired, and holding the hash of Token.
    private readonly User user = new()
    {
        Id = Guid.NewGuid(),
        Username = Username,
        Role = Roles.User,
        Password = "unused",
        // The lowest work factor BCrypt allows, only to keep the tests quick.
        RefreshTokenHash = BCrypt.Net.BCrypt.HashPassword(Token, workFactor: 4),
        RefreshTokenExpiresAt = DateTime.UtcNow.AddDays(1),
    };

    public AuthServiceRefreshTests()
    {
        // Real BCrypt behind the mock, so an empty hash fails here as it would in the app.
        var real = new BCryptPasswordHasher();
        hasher.Setup(h => h.Verify(It.IsAny<string>(), It.IsAny<string>()))
            .Returns((string secret, string hash) => real.Verify(secret, hash));
        hasher.Setup(h => h.Hash(It.IsAny<string>()))
            .Returns((string secret) => BCrypt.Net.BCrypt.HashPassword(secret, workFactor: 4));

        users.Setup(r => r.FindByUsername(Username)).ReturnsAsync(user);

        var generator = new Mock<IJwtTokenGenerator>();
        generator.Setup(g => g.GenerateToken(user.Id.ToString(), Username, Roles.User)).Returns("new-access-token");

        service = new AuthService(users.Object, generator.Object, hasher.Object, NullLogger<AuthService>.Instance, TimeProvider.System);
    }

    private Task<AuthResult> Refresh(string token, string username = Username) =>
        service.GetRefreshTokken(new RefreshTokkenParams { Email = username, RefreshToken = token });

    private async Task AssertRefused(string message, int verifications, string token = Token, string username = Username)
    {
        var hash = user.RefreshTokenHash;

        var thrown = await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Refresh(token, username));

        Assert.Equal(message, thrown.Message);
        hasher.Verify(h => h.Verify(It.IsAny<string>(), It.IsAny<string>()), Times.Exactly(verifications));
        users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);
        Assert.Equal(hash, user.RefreshTokenHash);
    }

    [Fact]
    public async Task A_revoked_session_is_refused_without_looking_at_the_token()
    {
        user.RefreshTokenRevokeAt = DateTime.UtcNow.AddMinutes(-1);

        await AssertRefused("Refresh token has been revoked.", verifications: 0);
    }

    [Fact]
    public async Task An_expired_session_is_refused_without_looking_at_the_token()
    {
        user.RefreshTokenExpiresAt = DateTime.UtcNow.AddMinutes(-1);

        await AssertRefused("Refresh token has expired.", verifications: 0);
    }

    [Fact]
    public async Task An_account_that_never_signed_in_is_refused_as_expired()
    {
        user.RefreshTokenHash = string.Empty;
        user.RefreshTokenExpiresAt = null;

        await AssertRefused("Refresh token has expired.", verifications: 0);
    }

    [Fact]
    public Task A_wrong_token_on_a_live_session_is_refused_after_one_verification() =>
        AssertRefused("Invalid refresh token.", verifications: 1, token: "made-up-token");

    [Fact]
    public Task An_unknown_account_is_refused_without_a_verification() =>
        AssertRefused("Invalid refresh token.", verifications: 0, username: "nobody");

    [Fact]
    public async Task The_session_token_is_exchanged_for_a_new_pair()
    {
        var oldHash = user.RefreshTokenHash;
        var oldExpiry = user.RefreshTokenExpiresAt;

        var result = await Refresh(Token);

        Assert.Equal("new-access-token", result.AccessToken);
        Assert.NotEqual(Token, result.RefreshToken);
        Assert.NotEqual(oldHash, user.RefreshTokenHash);
        Assert.True(BCrypt.Net.BCrypt.Verify(result.RefreshToken, user.RefreshTokenHash));
        Assert.True(user.RefreshTokenExpiresAt > oldExpiry);
        Assert.Null(user.RefreshTokenRevokeAt);
        hasher.Verify(h => h.Verify(It.IsAny<string>(), It.IsAny<string>()), Times.Once);
        users.Verify(r => r.Update(user), Times.Once);
    }
}
