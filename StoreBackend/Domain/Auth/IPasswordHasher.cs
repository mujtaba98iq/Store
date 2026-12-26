namespace Domain.Auth;

/// <summary>
/// The slow hash behind passwords and refresh tokens. A port so that the number of
/// verifications a request costs - which its response time gives away - can be tested.
/// </summary>
public interface IPasswordHasher
{
    string Hash(string secret);
    bool Verify(string secret, string hash);
}
