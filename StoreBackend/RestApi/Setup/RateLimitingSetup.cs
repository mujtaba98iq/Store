using System.Globalization;
using System.Security.Claims;
using System.Threading.RateLimiting;
using RestApi.Auth;
using RestApi.ErrorHandling;

namespace RestApi.Setup;

public static class RateLimitingSetup
{
    /// <summary>Sign-in attempts, per client address.</summary>
    public const int AuthPermitsPerIp = 10;

    /// <summary>
    /// Session renewals, per client address. Higher than sign-in and apart from it:
    /// every open session renews on its own, and mobile carriers put many customers
    /// behind one address.
    /// </summary>
    public const int RefreshPermitsPerIp = 30;

    public const int LogoutPermitsPerIp = 5;

    public static readonly TimeSpan PerIpWindow = TimeSpan.FromMinutes(1);

    /// <summary>Coupon previews, per signed-in user. Each one tests whether a code exists.</summary>
    public const int CouponPreviewPermitsPerUser = 20;

    public static readonly TimeSpan CouponPreviewWindow = TimeSpan.FromMinutes(1);

    /// <summary>Login only, per username, from however many addresses.</summary>
    public const int LoginPermitsPerUsername = 5;

    /// <summary>Kept short: anyone who knows a username can use up its attempts.</summary>
    public static readonly TimeSpan PerUsernameWindow = TimeSpan.FromMinutes(15);

    public const string TooManyRequestsMessage = "Too many requests. Please try again later.";

    public static WebApplicationBuilder AddAuthRateLimiting(this WebApplicationBuilder builder)
    {
        builder.Services.AddSingleton<LoginUsernameLimiter>();
        builder.Services.AddScoped<LimitLoginPerUsernameFilter>();

        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            options.OnRejected = async (context, cancellationToken) =>
            {
                var httpContext = context.HttpContext;

                httpContext.RequestServices.GetRequiredService<ILoggerFactory>()
                    .CreateLogger(typeof(RateLimitingSetup))
                    .LogWarning(
                        "Rate limit reached on {Path} by {ClientIp}",
                        httpContext.Request.Path,
                        httpContext.Connection.RemoteIpAddress);

                SetRetryAfter(httpContext.Response, context.Lease);
                await httpContext.Response.WriteAsJsonAsync(
                    new ApiError { Message = TooManyRequestsMessage }, cancellationToken);
            };

            options.AddPolicy("AuthLimiter", httpContext => PerIp(httpContext, AuthPermitsPerIp));
            options.AddPolicy("RefreshLimiter", httpContext => PerIp(httpContext, RefreshPermitsPerIp));

            // A budget of its own, so signing out never uses up the attempts to sign in.
            options.AddPolicy("LogoutLimiter", httpContext => PerIp(httpContext, LogoutPermitsPerIp));
            options.AddPolicy("CouponPreviewLimiter", PerUser);
        });

        return builder;
    }

    public static void SetRetryAfter(HttpResponse response, RateLimitLease lease)
    {
        if (lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            response.Headers.RetryAfter =
                ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
        }
    }

    // By the id in the token, which is only there because the limiter runs after
    // authentication (see ApiPipelineSetup).
    private static RateLimitPartition<string> PerUser(HttpContext httpContext) =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = CouponPreviewPermitsPerUser,
                Window = CouponPreviewWindow,
                QueueLimit = 0
            });

    // RemoteIpAddress is the client's own when a trusted proxy named it (see
    // ForwardedHeadersSetup), and otherwise whoever opened the connection.
    private static RateLimitPartition<string> PerIp(HttpContext httpContext, int permits) =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permits,
                Window = PerIpWindow,
                QueueLimit = 0
            });
}
