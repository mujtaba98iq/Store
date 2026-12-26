using Domain.Auth;
using Domain.Users;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Domain.Test.Auth;

/// <summary>Both ways of getting an access token go through the one generator.</summary>
public class AuthServiceTests
{
    private const string Password = "correct horse";
    private const string RefreshToken = "current-refresh-token";

    private readonly Mock<IUsersRepository> users = new();
    private readonly Mock<IJwtTokenGenerator> generator = new(MockBehavior.Strict);

    private readonly User user = new()
    {
        Id = Guid.NewGuid(),
        Username = "hussen.iq",
        Role = "Admin",
        // The lowest work factor BCrypt allows, only to keep the tests quick.
        Password = BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4),
        RefreshTokenHash = BCrypt.Net.BCrypt.HashPassword(RefreshToken, workFactor: 4),
        RefreshTokenExpiresAt = DateTime.UtcNow.AddDays(1),
    };

    private AuthService Service()
    {
        users.Setup(r => r.FindByUsername(user.Username)).ReturnsAsync(user);
        return new AuthService(users.Object, generator.Object, new BCryptPasswordHasher(), NullLogger<AuthService>.Instance, TimeProvider.System);
    }

    private void GeneratorReturns(string token) =>
        generator.Setup(g => g.GenerateToken(user.Id.ToString(), user.Username, user.Role)).Returns(token);

    [Fact]
    public async Task Login_answers_with_the_generator_token_for_that_user()
    {
        GeneratorReturns("issued-at-login");

        var result = await Service().Login(new LoginParams { Username = user.Username, Password = Password });

        Assert.Equal("issued-at-login", result.AccessToken);
    }

    [Fact]
    public async Task Refresh_answers_with_the_generator_token_for_that_user()
    {
        GeneratorReturns("issued-at-refresh");

        var result = await Service().GetRefreshTokken(
            new RefreshTokkenParams { Email = user.Username, RefreshToken = RefreshToken });

        Assert.Equal("issued-at-refresh", result.AccessToken);
    }

    [Fact]
    public async Task Login_with_a_wrong_password_issues_nothing()
    {
        var service = Service();

        await Assert.ThrowsAsync<UnauthorizedAccessException>(
            () => service.Login(new LoginParams { Username = user.Username, Password = "wrong" }));

        generator.VerifyNoOtherCalls();
    }

    private void GeneratorFails() =>
        generator.Setup(g => g.GenerateToken(user.Id.ToString(), user.Username, user.Role))
            .Throws(new InvalidOperationException("no signing key"));

    [Fact]
    public async Task Login_saves_nothing_when_no_access_token_can_be_issued()
    {
        GeneratorFails();
        var service = Service();

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => service.Login(new LoginParams { Username = user.Username, Password = Password }));

        users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);
    }

    [Fact]
    public async Task Refresh_saves_nothing_when_no_access_token_can_be_issued()
    {
        GeneratorFails();
        var service = Service();

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => service.GetRefreshTokken(
                new RefreshTokkenParams { Email = user.Username, RefreshToken = RefreshToken }));

        users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);
    }
}
