using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using RestApi.ErrorHandling;
using RestApi.Setup;

namespace RestApi.Auth;

/// <summary>
/// Refuses a sign-in with 429 once its username has had too many attempts. A filter,
/// because the username is in the body and is only known after model binding.
/// </summary>
public sealed class LimitLoginPerUsernameFilter(
    LoginUsernameLimiter limiter,
    ILogger<LimitLoginPerUsernameFilter> logger) : IActionFilter
{
    public void OnActionExecuting(ActionExecutingContext context)
    {
        var request = context.ActionArguments.Values.OfType<LoginRequest>().Single();

        using var lease = limiter.Attempt(request.Username);

        if (lease.IsAcquired)
        {
            return;
        }

        // Without the username: people type passwords into that box.
        logger.LogWarning(
            "Per-username sign-in limit reached by {ClientIp}",
            context.HttpContext.Connection.RemoteIpAddress);

        RateLimitingSetup.SetRetryAfter(context.HttpContext.Response, lease);
        context.Result = new ObjectResult(new ApiError { Message = RateLimitingSetup.TooManyRequestsMessage })
        {
            StatusCode = StatusCodes.Status429TooManyRequests
        };
    }

    public void OnActionExecuted(ActionExecutedContext context)
    {
    }
}
