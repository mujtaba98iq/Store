using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Domain.Auth;
using Domain.Users;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using RestApi.Setup;
using RestApi.Users.Controllers;

namespace RestApi.Test.Users;

/// <summary>
/// The real users controller behind the real authentication, with the service faked
/// so that no database is needed.
/// </summary>
public sealed class UsersEndpointRoleTests : IAsyncLifetime
{
    private static readonly Guid CallerId = Guid.NewGuid();

    private readonly Mock<IUserService> users = new();

    private WebApplication app = null!;
    private HttpClient client = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Testing" });

        // Drops the appsettings files that come along with the RestApi reference.
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:SecretKey"] = "test-only-signing-key-0123456789abcdef",
            ["Jwt:Issuer"] = "test-issuer",
            ["Jwt:Audience"] = "test-audience",
        });
        builder.WebHost.UseTestServer();
        builder.AddAuth();
        builder.AddUsersModule();
        builder.Services.AddSingleton(users.Object);
        builder.Services.AddControllers().AddApplicationPart(typeof(UsersController).Assembly);

        users.Setup(s => s.Update(It.IsAny<UpdateUserParams>())).ReturnsAsync(new User
        {
            Id = CallerId,
            Username = "hussen.iq",
            Password = "hash",
            Role = Roles.Admin,
            RefreshTokenHash = string.Empty,
            CreatedById = "1",
        });

        app = builder.Build();
        app.UseAuthentication();
        app.UseAuthorization();
        app.MapControllers();

        await app.StartAsync();
        client = app.GetTestClient();
    }

    public async Task DisposeAsync()
    {
        client.Dispose();
        await app.DisposeAsync();
    }

    private async Task<HttpStatusCode> PatchOwnRole(string callerRole, string newRole)
    {
        var token = app.Services.GetRequiredService<IJwtTokenGenerator>()
            .GenerateToken(CallerId.ToString(), "hussen.iq", callerRole);

        using var request = new HttpRequestMessage(HttpMethod.Patch, $"/api/Users/{CallerId}")
        {
            Content = JsonContent.Create(new { role = newRole }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var response = await client.SendAsync(request);
        return response.StatusCode;
    }

    [Theory]
    [InlineData("Admin", false, HttpStatusCode.OK)] // an admin reads anybody's record
    [InlineData("User", false, HttpStatusCode.Forbidden)]
    [InlineData("User", true, HttpStatusCode.OK)] // and a user only their own
    public async Task Shows_a_record_to_its_owner_or_an_admin(
        string callerRole,
        bool ownRecord,
        HttpStatusCode expected)
    {
        var id = ownRecord ? CallerId : Guid.NewGuid();
        users.Setup(s => s.FindById(id)).ReturnsAsync(new User
        {
            Id = id,
            Username = "someone",
            Password = "hash",
            Role = Roles.User,
            RefreshTokenHash = string.Empty,
            CreatedById = "1",
        });
        var token = app.Services.GetRequiredService<IJwtTokenGenerator>()
            .GenerateToken(CallerId.ToString(), "hussen.iq", callerRole);

        using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/Users/{id}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var response = await client.SendAsync(request);

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData("User")]
    [InlineData("admin")] // role matching is case-sensitive
    [InlineData("Admin ")]
    public async Task Refuses_a_caller_whose_role_is_not_exactly_admin(string callerRole)
    {
        Assert.Equal(HttpStatusCode.Forbidden, await PatchOwnRole(callerRole, "Admin"));

        users.Verify(s => s.Update(It.IsAny<UpdateUserParams>()), Times.Never);
    }

    [Fact]
    public async Task Lets_an_admin_change_a_role()
    {
        Assert.Equal(HttpStatusCode.OK, await PatchOwnRole("Admin", "User"));

        users.Verify(s => s.Update(It.Is<UpdateUserParams>(p => p.Role == "User")), Times.Once);
    }

    [Fact]
    public async Task Answers_an_admin_sending_an_unknown_role_with_400()
    {
        Assert.Equal(HttpStatusCode.BadRequest, await PatchOwnRole("Admin", "Owner"));

        users.Verify(s => s.Update(It.IsAny<UpdateUserParams>()), Times.Never);
    }
}
