using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using RestApi.Setup;

namespace RestApi.Auth;

/// <summary>
/// Sign-in attempts per username, held in this process's memory. Every name is counted,
/// whether or not such an account exists, so a refusal says nothing about that.
/// </summary>
public sealed class LoginUsernameLimiter : IDisposable
{
    private readonly PartitionedRateLimiter<string> limiter = PartitionedRateLimiter.Create<string, string>(
        username => RateLimitPartition.GetFixedWindowLimiter(
            Key(username),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = RateLimitingSetup.LoginPermitsPerUsername,
                Window = RateLimitingSetup.PerUsernameWindow,
                QueueLimit = 0
            }));

    public RateLimitLease Attempt(string username) => limiter.AttemptAcquire(username);

    public void Dispose() => limiter.Dispose();

    // Hashed only to give every key the same small size: the name is the caller's
    // text, has no length limit, and is held for the whole window.
    private static string Key(string username) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(username.Trim().ToUpperInvariant())));
}
