namespace Sheard.Type;

public static class ListingQueryExtensions
{
    /// <summary>The one place a listing query is cut down to a page.</summary>
    public static IQueryable<T> Paginate<T>(this IQueryable<T> query, ListingOptions options) =>
        query.Skip(options.Offset()).Take(options.EffectivePageSize());
}
