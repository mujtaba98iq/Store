using System.Reflection;
using Domain.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestApi.Users.Controllers;

namespace RestApi.Test.Users;

public class RoleAttributeTests
{
    private const BindingFlags Actions = BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly;

    [Fact]
    public void Role_names_are_the_ones_stored_and_issued()
    {
        Assert.Equal("User", Roles.User);
        Assert.Equal("Admin", Roles.Admin);
        Assert.Equal("User,Admin", Roles.UserOrAdmin);
    }

    /// <summary>A misspelt role in an attribute compiles, and then locks everybody out.</summary>
    [Fact]
    public void Every_controller_and_action_names_only_real_roles()
    {
        var named = typeof(UsersController).Assembly.GetTypes()
            .Where(type => typeof(ControllerBase).IsAssignableFrom(type))
            .SelectMany(type => type.GetMethods(Actions).Cast<MemberInfo>().Prepend(type))
            .SelectMany(member => member.GetCustomAttributes<AuthorizeAttribute>()
                .Where(attribute => attribute.Roles is not null)
                .SelectMany(attribute => attribute.Roles!.Split(',')
                    .Select(role => (Where: $"{member.DeclaringType?.Name}.{member.Name}", Role: role))))
            .ToList();

        Assert.NotEmpty(named);
        Assert.DoesNotContain(named, use => !Roles.IsValid(use.Role));
    }

    [Theory]
    [InlineData(nameof(UsersController.Create))]
    [InlineData(nameof(UsersController.Update))]
    public void Only_an_admin_can_set_a_role(string action)
    {
        var method = typeof(UsersController).GetMethod(action)!;

        Assert.Equal(Roles.Admin, Assert.Single(method.GetCustomAttributes<AuthorizeAttribute>()).Roles);
        Assert.Empty(method.GetCustomAttributes<AllowAnonymousAttribute>());
    }
}
