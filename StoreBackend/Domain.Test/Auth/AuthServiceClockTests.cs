using Domain.Auth;
using Domain.Users;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Domain.Test.Auth;

/// <summary>
/// A session's times come from the injected clock, in UTC. The clock stands far from
/// the machine's own, so a time read from anywhere else shows.
/// </summary>
public class AuthServiceClockTests
{
    private const string Username = "hussen.iq";
    private const string Password = "correct horse";

    private static readonly DateTimeOffset SignedInAt = new(2040, 3, 10, 22, 30, 0, TimeSpan.Zero);

    private readonly FakeClock clock = new() { Now = SignedInAt };
    private readonly Mock<IUsersRepository> users = new();
    private readonly AuthService service;

    private readonly User user = new()
    {
        Id = Guid.NewGuid(),
        Username = Username,
        Role = Roles.User,
        // The lowest work factor BCrypt allows, only to keep the tests quick.
        Password = BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4),
        RefreshTokenHash = string.Empty,
    };

    public AuthServiceClockTests()
    {
        users.Setup(r => r.FindByUsername(Username)).ReturnsAsync(user);
        service = new AuthService(
            users.Object,
            Mock.Of<IJwtTokenGenerator>(),
            new BCryptPasswordHasher(),
            NullLogger<AuthService>.Instance,
            clock);
    }

    private Task<AuthResult> Login() =>
        service.Login(new LoginParams { Username = Username, Password = Password });

    private Task<AuthResult> Refresh(string token) =>
        service.GetRefreshTokken(new RefreshTokkenParams { Email = Username, RefreshToken = token });

    private static void AssertUtc(DateTimeOffset expected, DateTime? actual)
    {
        Assert.Equal(expected.UtcDateTime, actual);
        Assert.Equal(DateTimeKind.Utc, actual!.Value.Kind);
    }

    /// <summary>The server's zone, in hours from UTC. It must change nothing.</summary>
    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public async Task A_refresh_token_is_good_one_second_short_of_seven_days(int zone)
    {
        clock.UseZone(zone);
        var session = await Login();
        AssertUtc(SignedInAt.AddDays(7), user.RefreshTokenExpiresAt);

        clock.Now = SignedInAt.AddDays(7).AddSeconds(-1);
        await Refresh(session.RefreshToken);

        // The new token's seven days start at the refresh.
        AssertUtc(clock.Now.AddDays(7), user.RefreshTokenExpiresAt);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public async Task A_refresh_token_is_refused_at_exactly_seven_days(int zone)
    {
        clock.UseZone(zone);
        var session = await Login();

        clock.Now = SignedInAt.AddDays(7);
        var thrown = await Assert.ThrowsAsync<UnauthorizedAccessException>(() => Refresh(session.RefreshToken));

        Assert.Equal("Refresh token has expired.", thrown.Message);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public async Task Signing_out_is_stamped_in_utc(int zone)
    {
        clock.UseZone(zone);
        var session = await Login();

        clock.Now = SignedInAt.AddHours(1);
        await service.Logout(new LogoutParams { Email = Username, RefreshToken = session.RefreshToken });

        AssertUtc(SignedInAt.AddHours(1), user.RefreshTokenRevokeAt);
    }

    /// <summary>Or an account that had signed out once could never refresh again.</summary>
    [Fact]
    public async Task Signing_in_after_signing_out_gives_a_session_that_refreshes()
    {
        var first = await Login();
        await service.Logout(new LogoutParams { Email = Username, RefreshToken = first.RefreshToken });
        Assert.NotNull(user.RefreshTokenRevokeAt);

        var second = await Login();
        var renewed = await Refresh(second.RefreshToken);

        Assert.Null(user.RefreshTokenRevokeAt);
        Assert.NotEqual(second.RefreshToken, renewed.RefreshToken);
    }

    private sealed class FakeClock : TimeProvider
    {
        private TimeZoneInfo zone = TimeZoneInfo.Utc;

        public DateTimeOffset Now { get; set; }

        public override TimeZoneInfo LocalTimeZone => zone;

        public override DateTimeOffset GetUtcNow() => Now;

        public void UseZone(int hours) =>
            zone = TimeZoneInfo.CreateCustomTimeZone("test", TimeSpan.FromHours(hours), "test", "test");
    }
}
