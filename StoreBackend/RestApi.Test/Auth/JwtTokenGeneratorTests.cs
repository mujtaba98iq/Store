using System.Text.Json;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using RestApi.Setup;

namespace RestApi.Test.Auth;

/// <summary>
/// The payload is read raw: the web client and the server both look claims up by the
/// exact key, so a library that renames one on the way in or out must not hide it.
/// </summary>
public class JwtTokenGeneratorTests
{
    private const string NameIdentifierKey = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier";
    private const string EmailKey = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress";

    private static readonly DateTimeOffset Now = new(2030, 1, 1, 12, 0, 0, TimeSpan.Zero);

    private static JsonElement Payload(int? accessTokenMinutes = null) => Segment(1, accessTokenMinutes);

    /// <summary>Issues a token and decodes its header (0) or its payload (1).</summary>
    private static JsonElement Segment(int index, int? accessTokenMinutes = null)
    {
        var settings = new JwtSettings
        {
            SecretKey = "test-only-signing-key-0123456789abcdef",
            Issuer = "test-issuer",
            Audience = "test-audience",
        };
        if (accessTokenMinutes is { } minutes)
        {
            settings.AccessTokenMinutes = minutes;
        }

        var token = new JwtTokenGenerator(Options.Create(settings), new FixedClock(Now))
            .GenerateToken("user-id-1", "hussen.iq", "Admin");

        return JsonDocument.Parse(Base64UrlEncoder.Decode(token.Split('.')[index])).RootElement.Clone();
    }

    [Fact]
    public void Signs_with_HS256()
    {
        var header = Segment(0).EnumerateObject()
            .ToDictionary(field => field.Name, field => field.Value.GetString());

        Assert.Equal(
            new Dictionary<string, string?> { ["alg"] = "HS256", ["typ"] = "JWT" },
            header);
    }

    [Fact]
    public void Writes_exactly_the_claim_keys_its_readers_expect()
    {
        var keys = Payload().EnumerateObject().Select(claim => claim.Name).Order(StringComparer.Ordinal);

        Assert.Equal(
            new[] { NameIdentifierKey, EmailKey, "role", "exp", "iss", "aud" }.Order(StringComparer.Ordinal),
            keys);
    }

    [Fact]
    public void Puts_each_value_under_its_own_key()
    {
        var payload = Payload();

        Assert.Equal("user-id-1", payload.GetProperty(NameIdentifierKey).GetString());
        Assert.Equal("hussen.iq", payload.GetProperty(EmailKey).GetString());
        Assert.Equal("Admin", payload.GetProperty("role").GetString());
        Assert.Equal("test-issuer", payload.GetProperty("iss").GetString());
        Assert.Equal("test-audience", payload.GetProperty("aud").GetString());
    }

    [Theory]
    [InlineData(null, 30)] // nothing configured
    [InlineData(5, 5)]
    [InlineData(90, 90)]
    public void Expires_the_configured_number_of_minutes_from_now(int? configured, int expected)
    {
        var exp = Payload(configured).GetProperty("exp").GetInt64();

        Assert.Equal(Now.AddMinutes(expected).ToUnixTimeSeconds(), exp);
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
