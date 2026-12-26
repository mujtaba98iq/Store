namespace Domain.Auth;

/// <summary>BCrypt at the library's default work factor, the same one account passwords are stored with.</summary>
public class BCryptPasswordHasher : IPasswordHasher
{
    public string Hash(string secret) => BCrypt.Net.BCrypt.HashPassword(secret);

    public bool Verify(string secret, string hash) => BCrypt.Net.BCrypt.Verify(secret, hash);
}
