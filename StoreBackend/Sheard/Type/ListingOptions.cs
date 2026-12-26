
namespace Sheard.Type;

public class ListingOptions
{
    public const int DefaultPageSize = 10;

    /// <summary>The most rows one page holds. The admin lookups ask for this many.</summary>
    public const int MaxPageSize = 200;

    public int Page { get; init; }
    public int PageSize { get; init; } = DefaultPageSize;
    public OrderDirection? OrderByDirection { get; init; } = OrderDirection.Desc;

    // Methods, not properties, so that model binding and the API description do not
    // take them for query parameters.

    /// <summary>The size actually served: the default for 0 or less, never above the maximum.</summary>
    public int EffectivePageSize() => PageSize <= 0 ? DefaultPageSize : Math.Min(PageSize, MaxPageSize);

    /// <summary>
    /// Rows before the requested page. Worked out as long and capped, because in int a
    /// huge page number wraps round to a negative offset or to some other page.
    /// </summary>
    public int Offset() => (int)Math.Min((Math.Max(Page, 1) - 1L) * EffectivePageSize(), int.MaxValue);
}
