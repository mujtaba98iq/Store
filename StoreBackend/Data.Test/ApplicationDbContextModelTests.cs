using Domain.Carts;
using Domain.Coupons;
using Domain.Inventories;
using Domain.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;

namespace Data.Test;

/// <summary>
/// Checks the model EF builds its migrations from. No database is opened, so this
/// says nothing about what any particular database currently holds.
/// </summary>
public class ApplicationDbContextModelTests
{
    private const string LiveRowsOnly = "\"DeletedAt\" IS NULL";

    /// <summary>
    /// The indexes that stop two concurrent requests from each creating the same
    /// thing. A filtered one ignores soft-deleted rows.
    /// </summary>
    [Theory]
    [InlineData(typeof(Inventory), new[] { nameof(Inventory.ProductVariantId) }, LiveRowsOnly)]
    [InlineData(typeof(CartItem), new[] { nameof(CartItem.CartId), nameof(CartItem.ProductVariantId) }, LiveRowsOnly)]
    [InlineData(typeof(Coupon), new[] { nameof(Coupon.Code) }, LiveRowsOnly)]
    [InlineData(typeof(Order), new[] { nameof(Order.OrderNumber) }, null)]
    public void Keeps_a_unique_index(Type entity, string[] properties, string? filter)
    {
        using var context = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql("Host=unused").Options);

        // The design-time model is the one `dotnet ef migrations add` generates from.
        var model = context.GetService<IDesignTimeModel>().Model;

        var index = Assert.Single(
            model.FindEntityType(entity)!.GetIndexes(),
            candidate => candidate.Properties.Select(property => property.Name).SequenceEqual(properties));

        Assert.True(index.IsUnique);
        Assert.Equal(filter, index.GetFilter());
    }
}
