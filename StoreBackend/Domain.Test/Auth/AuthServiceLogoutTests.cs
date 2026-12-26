using Domain.Auth;
using Domain.Users;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Domain.Test.Auth;

/// <summary>Logout ends the session whose token it is shown, and nothing else.</summary>
public class AuthServiceLogoutTests
{
    private const string Username = "hussen.iq";
    private const string Token = "current-refresh-token";

    private readonly Mock<IUsersRepository> users = new();
    private readonly AuthService service;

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

    public AuthServiceLogoutTests()
    {
        users.Setup(r => r.FindByUsername(Username)).ReturnsAsync(user);
        service = new AuthService(users.Object, Mock.Of<IJwtTokenGenerator>(), new BCryptPasswordHasher(), NullLogger<AuthService>.Instance, TimeProvider.System);
    }

    private Task Logout(string token, string username = Username) =>
        service.Logout(new LogoutParams { Email = username, RefreshToken = token });

    private Task<AuthResult> Refresh(string token) =>
        service.GetRefreshTokken(new RefreshTokkenParams { Email = Username, RefreshToken = token });

    private void AssertNothingSaved() => users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);

    [Fact]
    public async Task With_the_session_token_revokes_and_forgets_it()
    {
        var before = DateTime.UtcNow;

        await Logout(Token);

        Assert.InRange(user.RefreshTokenRevokeAt!.Value, before, DateTime.UtcNow);
        Assert.Empty(user.RefreshTokenHash);
        Assert.Null(user.RefreshTokenExpiresAt);
        users.Verify(r => r.Update(user), Times.Once);
    }

    [Fact]
    public async Task The_token_no_longer_refreshes_afterwards()
    {
        await Logout(Token);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Refresh(Token));
    }

    [Fact]
    public async Task Twice_is_harmless()
    {
        await Logout(Token);
        await Logout(Token);

        users.Verify(r => r.Update(It.IsAny<User>()), Times.Once);
    }

    /// <summary>Anyone can know a username; that alone must not end its session.</summary>
    [Fact]
    public async Task With_another_token_leaves_the_session_working()
    {
        var hash = user.RefreshTokenHash;

        await Logout("a-token-somebody-made-up");

        Assert.Equal(hash, user.RefreshTokenHash);
        Assert.Null(user.RefreshTokenRevokeAt);
        AssertNothingSaved();
        Assert.NotEmpty((await Refresh(Token)).RefreshToken);
    }

    [Fact]
    public async Task For_an_unknown_or_deleted_account_does_nothing()
    {
        // The repository answers null for both: it skips soft-deleted rows.
        await Logout(Token, "nobody");

        AssertNothingSaved();
    }

    [Fact]
    public async Task For_an_account_that_never_signed_in_does_nothing()
    {
        user.RefreshTokenHash = string.Empty;
        user.RefreshTokenExpiresAt = null;

        await Logout(Token);

        Assert.Null(user.RefreshTokenRevokeAt);
        AssertNothingSaved();
    }

    [Fact]
    public async Task After_the_token_has_expired_still_revokes_it()
    {
        user.RefreshTokenExpiresAt = DateTime.UtcNow.AddDays(-1);

        await Logout(Token);

        Assert.NotNull(user.RefreshTokenRevokeAt);
    }
}
