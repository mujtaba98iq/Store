using System.IdentityModel.Tokens.Jwt;
using Domain.Auth;
using Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using RestApi.Setup;

namespace RestApi.Test.Auth;

/// <summary>
/// As the application wires it: the access token and the refresh token take their
/// times from the one registered clock.
/// </summary>
public class AuthClockWiringTests
{
    private static readonly DateTimeOffset Now = new(2040, 3, 10, 22, 30, 0, TimeSpan.Zero);

    [Fact]
    public async Task Both_expiries_follow_the_registered_clock()
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            Username = "hussen.iq",
            Role = Roles.User,
            Password = BCrypt.Net.BCrypt.HashPassword("correct horse", workFactor: 4),
            RefreshTokenHash = string.Empty,
        };
        var users = new Mock<IUsersRepository>();
        users.Setup(r => r.FindByUsername(user.Username)).ReturnsAsync(user);

        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });

        // Drops the appsettings files that come along with the RestApi reference.
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:SecretKey"] = "test-only-signing-key-0123456789abcdef",
            ["Jwt:Issuer"] = "test-issuer",
            ["Jwt:Audience"] = "test-audience",
        });
        // Registered first, so it stands in for the system clock AddAuth would add.
        builder.Services.AddSingleton<TimeProvider>(new FixedClock(Now));
        builder.AddAuth();
        builder.Services.AddSingleton(users.Object);

        await using var app = builder.Build();
        using var scope = app.Services.CreateScope();

        var session = await scope.ServiceProvider.GetRequiredService<IAuthService>()
            .Login(new LoginParams { Username = user.Username, Password = "correct horse" });

        var accessToken = new JwtSecurityTokenHandler().ReadJwtToken(session.AccessToken);
        Assert.Equal(Now.AddMinutes(30).UtcDateTime, accessToken.ValidTo);
        Assert.Equal(Now.AddDays(7).UtcDateTime, user.RefreshTokenExpiresAt);
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
