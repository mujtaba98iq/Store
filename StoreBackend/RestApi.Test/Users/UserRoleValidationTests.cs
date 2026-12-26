using FluentValidation.Results;
using RestApi.Users;

namespace RestApi.Test.Users;

public class UserRoleValidationTests
{
    private const string Message = "Role must be User or Admin.";

    private static ValidationResult Create(string? role) =>
        new CreateUserRequestValidator().Validate(
            new CreateUserRequest { Username = "hussen.iq", Password = "secret123", Role = role! });

    private static ValidationResult Update(string? role) =>
        new UpdateUserRequestValidator().Validate(new UpdateUserRequest { Role = role });

    private static void AssertRefused(ValidationResult result)
    {
        Assert.All(result.Errors, error => Assert.Equal("Role", error.PropertyName));
        Assert.Contains(result.Errors, error => error.ErrorMessage == Message);
    }

    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public void Create_accepts_each_role(string role) => Assert.True(Create(role).IsValid);

    [Theory]
    [InlineData("admin")]
    [InlineData("user")]
    [InlineData("Admin ")]
    [InlineData("Owner")]
    [InlineData("User,Admin")]
    [InlineData("")]
    [InlineData(null)]
    public void Create_refuses_anything_else(string? role) => AssertRefused(Create(role));

    [Theory]
    [InlineData(null)] // leave the role as it is
    [InlineData("User")]
    [InlineData("Admin")]
    public void Update_accepts_a_role_or_none(string? role) => Assert.True(Update(role).IsValid);

    [Theory]
    [InlineData("")]
    [InlineData("admin")]
    [InlineData("Admin ")]
    [InlineData("Owner")]
    public void Update_refuses_anything_else(string role) => AssertRefused(Update(role));
}
