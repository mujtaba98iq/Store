using Domain.Auth;
using Microsoft.Extensions.DependencyInjection.Extensions;
using System.Text;

namespace RestApi.Setup;

public static class AuthSetup
{
    /// <summary>HS256 needs a key of at least 256 bits.</summary>
    private const int MinimumSecretKeyBytes = 32;

    public static WebApplicationBuilder AddAuth(this WebApplicationBuilder builder)
    {
        // The messages name the key and never the value: they end up in the start-up log.
        builder.Services.AddOptions<JwtSettings>()
            .Bind(builder.Configuration.GetSection("Jwt"))
            .Validate(
                settings => !string.IsNullOrWhiteSpace(settings.SecretKey)
                    && Encoding.UTF8.GetByteCount(settings.SecretKey) >= MinimumSecretKeyBytes,
                "Jwt:SecretKey is missing or shorter than 32 bytes.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.Issuer), "Jwt:Issuer is missing.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.Audience), "Jwt:Audience is missing.")
            .ValidateOnStart();
        builder.ConfigureAuth();

        builder.Services.TryAddSingleton(TimeProvider.System);
        builder.Services.AddSingleton<IJwtTokenGenerator, JwtTokenGenerator>();
        builder.Services.AddSingleton<IPasswordHasher, BCryptPasswordHasher>();
        builder.Services.AddScoped<IAuthService, AuthService>();

        return builder;
    }
}
