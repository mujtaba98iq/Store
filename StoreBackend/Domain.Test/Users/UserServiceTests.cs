using Domain.Exeptions;
using Domain.Users;
using Moq;

namespace Domain.Test.Users;

/// <summary>The service holds the role rule even for a caller that skipped validation.</summary>
public class UserServiceTests
{
    private readonly Mock<IUsersRepository> users = new();

    private readonly User existing = new()
    {
        Id = Guid.NewGuid(),
        Username = "hussen.iq",
        Password = "hash",
        Role = Roles.Admin,
        RefreshTokenHash = string.Empty,
    };

    private UserService Service()
    {
        users.Setup(r => r.FindById(existing.Id)).ReturnsAsync(existing);
        users.Setup(r => r.Create(It.IsAny<User>())).ReturnsAsync((User user) => user);
        users.Setup(r => r.Update(It.IsAny<User>())).ReturnsAsync((User user) => user);
        return new UserService(users.Object);
    }

    private static CreateUserParams NewUser(string role) =>
        new() { Username = "new.user", Password = "secret123", Role = role, CreatedById = "1" };

    [Theory]
    [InlineData("admin")]
    [InlineData("Admin ")]
    [InlineData("Owner")]
    [InlineData("")]
    public async Task Create_refuses_an_unknown_role_and_saves_nothing(string role)
    {
        var thrown = await Assert.ThrowsAsync<InvalidUserRoleException>(() => Service().Create(NewUser(role)));

        Assert.Equal("Role must be User or Admin.", thrown.Message);
        users.Verify(r => r.Create(It.IsAny<User>()), Times.Never);
    }

    [Theory]
    [InlineData("admin")]
    [InlineData("Admin ")]
    [InlineData("Owner")]
    [InlineData("")]
    public async Task Update_refuses_an_unknown_role_and_changes_nothing(string role)
    {
        await Assert.ThrowsAsync<InvalidUserRoleException>(
            () => Service().Update(new UpdateUserParams { Id = existing.Id, Role = role }));

        Assert.Equal(Roles.Admin, existing.Role);
        users.Verify(r => r.Update(It.IsAny<User>()), Times.Never);
    }

    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public async Task Create_stores_a_valid_role_as_given(string role)
    {
        var created = await Service().Create(NewUser(role));

        Assert.Equal(role, created.Role);
    }

    [Theory]
    [InlineData("User")]
    [InlineData("Admin")]
    public async Task Update_stores_a_valid_role_as_given(string role)
    {
        var updated = await Service().Update(new UpdateUserParams { Id = existing.Id, Role = role });

        Assert.Equal(role, updated.Role);
    }

    [Fact]
    public async Task Update_without_a_role_keeps_the_one_already_there()
    {
        var updated = await Service().Update(new UpdateUserParams { Id = existing.Id });

        Assert.Equal(Roles.Admin, updated.Role);
    }
}
