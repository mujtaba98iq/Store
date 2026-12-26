namespace RestApi.Setup;

/// <summary>
/// The <c>Jwt</c> configuration section, used both to issue access tokens and to validate them.
/// </summary>
public class JwtSettings
{
    public string SecretKey { get; set; } = null!;
    public string Issuer { get; set; } = null!;
    public string Audience { get; set; } = null!;
    public int AccessTokenMinutes { get; set; } = 30;
}
