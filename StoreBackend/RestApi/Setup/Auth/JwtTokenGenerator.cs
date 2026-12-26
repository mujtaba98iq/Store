using Domain.Auth;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace RestApi.Setup;

public class JwtTokenGenerator(IOptions<JwtSettings> options, TimeProvider timeProvider) : IJwtTokenGenerator
{
    public string GenerateToken(string userId, string username, string role)
    {
        var settings = options.Value;

        var claims = new[]
        {
            // Unique identifier for the user
            new Claim(ClaimTypes.NameIdentifier, userId),

            // The username travels as the email claim; the web client reads it from there
            new Claim(ClaimTypes.Email, username),

            // Role (user or Admin) used later for authorization
            new Claim("role", role)
        };

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.SecretKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        // This constructor writes the claim types as given. A token handler's CreateToken
        // would shorten them, and both the client and the server read the full names.
        var token = new JwtSecurityToken(
            issuer: settings.Issuer,
            audience: settings.Audience,
            claims: claims,
            notBefore: null,
            expires: timeProvider.GetUtcNow().UtcDateTime.AddMinutes(settings.AccessTokenMinutes),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
