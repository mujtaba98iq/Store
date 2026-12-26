using System.Text.Json;
using Domain.Exeptions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using RestApi.ErrorHandling;

namespace RestApi.Test.Users;

public class InvalidUserRoleResponseTests
{
    [Fact]
    public async Task Answers_an_invalid_role_with_400_and_the_rule_own_sentence()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        var handler = new GlobalExceptionHandler(NullLogger<GlobalExceptionHandler>.Instance);

        await handler.TryHandleAsync(
            context, new InvalidUserRoleException("Role must be User or Admin."), CancellationToken.None);

        context.Response.Body.Position = 0;
        using var body = await JsonDocument.ParseAsync(context.Response.Body);

        Assert.Equal(StatusCodes.Status400BadRequest, context.Response.StatusCode);
        Assert.Equal("Role must be User or Admin.", body.RootElement.GetProperty("message").GetString());
    }
}
