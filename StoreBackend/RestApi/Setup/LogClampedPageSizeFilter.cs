using Microsoft.AspNetCore.Mvc.Filters;
using Sheard.Type;

namespace RestApi.Setup;

/// <summary>
/// Says in the log that a caller asked for a bigger page than it was given. The
/// limit itself is applied by <see cref="ListingOptions.EffectivePageSize"/>.
/// </summary>
public sealed class LogClampedPageSizeFilter(ILogger<LogClampedPageSizeFilter> logger) : IActionFilter
{
    public void OnActionExecuting(ActionExecutingContext context)
    {
        foreach (var options in context.ActionArguments.Values.OfType<ListingOptions>())
        {
            if (options.PageSize > ListingOptions.MaxPageSize)
            {
                logger.LogInformation(
                    "Page size {RequestedPageSize} clamped to {EffectivePageSize}",
                    options.PageSize,
                    options.EffectivePageSize());
            }
        }
    }

    public void OnActionExecuted(ActionExecutedContext context)
    {
    }
}
