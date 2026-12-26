using Sheard.Type;

namespace Sheard.Test;

public class ListingOptionsTests
{
    /// <summary>
    /// What a list endpoint does when the query string says nothing, as
    /// docs/api/README.md describes it.
    /// </summary>
    [Fact]
    public void Defaults_to_ten_rows_newest_first()
    {
        var options = new ListingOptions();

        Assert.Equal(10, options.PageSize);
        Assert.Equal(OrderDirection.Desc, options.OrderByDirection);
    }

    // The numbers are written out: the frontend's admin lookups depend on 200.
    [Theory]
    [InlineData(int.MinValue, 10)]
    [InlineData(-5, 10)]
    [InlineData(0, 10)]
    [InlineData(1, 1)]
    [InlineData(200, 200)]
    [InlineData(201, 200)]
    [InlineData(int.MaxValue, 200)]
    public void Serves_between_one_and_two_hundred_rows(int requested, int served) =>
        Assert.Equal(served, new ListingOptions { PageSize = requested }.EffectivePageSize());

    [Theory]
    [InlineData(-1, 10, 0)]
    [InlineData(0, 10, 0)]
    [InlineData(1, 10, 0)]
    [InlineData(3, 10, 20)]
    [InlineData(3, 100000, 400)] // counted in pages of the size actually served
    [InlineData(int.MaxValue, 1, int.MaxValue - 1)]
    [InlineData(int.MaxValue, 10, int.MaxValue)] // -20 in int arithmetic
    [InlineData(int.MaxValue, int.MaxValue, int.MaxValue)]
    [InlineData(429496731, 10, int.MaxValue)] // wraps to 4 in int arithmetic
    public void Never_computes_a_negative_or_wrapped_offset(int page, int pageSize, int offset) =>
        Assert.Equal(offset, new ListingOptions { Page = page, PageSize = pageSize }.Offset());
}
