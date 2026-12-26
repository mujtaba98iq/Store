using Domain.Users;
using Microsoft.Extensions.Logging;
using System.Security.Cryptography;

namespace Domain.Auth;

public class AuthService(
    IUsersRepository usersRepository,
    IJwtTokenGenerator jwtTokenGenerator,
    IPasswordHasher passwordHasher,
    ILogger<AuthService> logger,
    TimeProvider timeProvider) : IAuthService
{
    /// <summary>
    /// What a secret is checked against when there is no stored hash to check it
    /// against, so that answering takes as long as it does when there is one. Made from
    /// a secret nobody keeps, at the work factor real hashes have.
    /// </summary>
    private static readonly string DummyHash;

    // A static constructor rather than an initialiser, so the hash is made when the first
    // AuthService is created - the process's first login, refresh or logout - rather than
    // by whichever request first names an unknown account.
    static AuthService() =>
        DummyHash = BCrypt.Net.BCrypt.HashPassword(Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));

    // The one clock a session's times are written and checked by. Always UTC: the
    // columns carry no zone, so a local time would be read back as if it were UTC.
    private DateTime UtcNow => timeProvider.GetUtcNow().UtcDateTime;

    public async Task<AuthResult> Login(LoginParams loginParams)
    {
        var user = await usersRepository.FindByUsername(loginParams.Username);

        // Verified whether or not the account exists: returning early for an unknown
        // name would tell it apart from a wrong password by how fast the reply came.
        bool passwordValid = passwordHasher.Verify(loginParams.Password, user?.Password ?? DummyHash);

        if (user is null || !passwordValid)
        {
            // A name that matched no account is left out: it is often a mistyped password.
            if (user is not null)
                logger.LogWarning("Invalid password for user {UserId}", user.Id);

            throw new UnauthorizedAccessException("Invalid username or password.");
        }

        // Issued before the save, so a signing failure leaves the stored refresh token as it was.
        var accessToken = jwtTokenGenerator.GenerateToken(user.Id.ToString(), user.Username, user.Role);

        var refreshToken = GenerateRefreshToken();

        user.RefreshTokenHash = passwordHasher.Hash(refreshToken);
        user.RefreshTokenExpiresAt = UtcNow.AddDays(7);
        user.RefreshTokenRevokeAt = null;

        await usersRepository.Update(user);

        return new AuthResult
        {
            AccessToken = accessToken,
            RefreshToken = refreshToken 
        };
    }

    private static string GenerateRefreshToken()
    {
        var bytes = new byte[64];
        using var rag = RandomNumberGenerator.Create();
        rag.GetBytes(bytes);
        return Convert.ToBase64String(bytes);
    }

    public async Task<AuthResult> GetRefreshTokken(RefreshTokkenParams refreshTokkenParams)
    {
        var user = await usersRepository.FindByUsername(refreshTokkenParams.Email)
            ?? throw new UnauthorizedAccessException("Invalid refresh token.");


        if(user.RefreshTokenRevokeAt != null)
        {
            logger.LogWarning("Refresh token has been revoked for user {Email}", refreshTokkenParams.Email);
            throw new UnauthorizedAccessException("Refresh token has been revoked.");
        }

        if(user.RefreshTokenExpiresAt == null || user.RefreshTokenExpiresAt <= UtcNow)
        {
            logger.LogWarning("Refresh token has expired for user {Email}", refreshTokkenParams.Email);
            throw new UnauthorizedAccessException("Refresh token has expired.");
        }

        bool refreshValid = passwordHasher.Verify(refreshTokkenParams.RefreshToken, user.RefreshTokenHash);

        if(!refreshValid)
        {
            logger.LogWarning("Invalid refresh token for user {Email}", refreshTokkenParams.Email);
           throw new UnauthorizedAccessException("Invalid refresh token.");
        }

        var newAccessToken = jwtTokenGenerator.GenerateToken(user.Id.ToString(), user.Username, user.Role);

        var newRefreshToken = GenerateRefreshToken();

        user.RefreshTokenHash = passwordHasher.Hash(newRefreshToken);
        user.RefreshTokenExpiresAt = UtcNow.AddDays(7);
        user.RefreshTokenRevokeAt = null;

        await usersRepository.Update(user);


        return new AuthResult
        {
            AccessToken = newAccessToken,
            RefreshToken = newRefreshToken
        };
    }

    public async Task Logout(LogoutParams logoutParams)
    {
        var user = await usersRepository.FindByUsername(logoutParams.Email);

        // An empty hash means no session, and BCrypt cannot read one. Exactly one
        // verification is run either way, so the reply's timing says nothing.
        var storedHash = string.IsNullOrEmpty(user?.RefreshTokenHash) ? null : user.RefreshTokenHash;
        bool tokenValid = passwordHasher.Verify(logoutParams.RefreshToken, storedHash ?? DummyHash);

        // No such account, no session on it, or a token that is not its session's: there
        // is nothing to end, and the caller is not told which.
        if (user is null || storedHash is null || !tokenValid)
        {
            return;
        }

        user.RefreshTokenRevokeAt = UtcNow;
        user.RefreshTokenHash = string.Empty;
        user.RefreshTokenExpiresAt = null;

        await usersRepository.Update(user);
    }
}
