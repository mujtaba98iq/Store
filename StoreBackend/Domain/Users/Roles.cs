namespace Domain.Users;

/// <summary>
/// The roles an account can have. ASP.NET Core matches role names exactly and
/// case-sensitively, so <c>"admin"</c> or <c>"Admin "</c> would grant nothing.
/// </summary>
public static class Roles
{
    public const string User = "User";
    public const string Admin = "Admin";

    /// <summary>For <c>[Authorize(Roles = ...)]</c>, where a comma means either role.</summary>
    public const string UserOrAdmin = User + "," + Admin;

    public static bool IsValid(string? role) => role is User or Admin;
}
