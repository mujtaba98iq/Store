using Domain.Carts;
using Domain.Products;
using Domain.ProductVariants;
using Domain.Users;
using Moq;

namespace Domain.Test.Carts;

/// <summary>
/// The price of a cart line is the server's to decide: the request names a variant
/// and a quantity, and nothing else about what it costs.
/// </summary>
public class CartServiceTests
{
    private readonly Mock<ICartsRepository> carts = new();
    private readonly Mock<ICartItemsRepository> cartItems = new();
    private readonly Mock<IProductVariantsRepository> variants = new();
    private readonly Mock<IProductsRepository> products = new();

    private readonly Cart cart = new() { Id = Guid.NewGuid(), UserId = Guid.NewGuid() };

    /// <summary>Adds a variant to an empty cart and returns the line that was stored.</summary>
    private async Task<CartItem> AddToCart(decimal? variantPrice, decimal? productPrice)
    {
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Name = "Shirt",
            Description = "A shirt",
            ImagePath = "shirt.png",
            Price = productPrice,
        };
        var variant = new ProductVariant
        {
            Id = Guid.NewGuid(),
            ProductId = product.Id,
            Sku = "SHIRT-M",
            Price = variantPrice,
        };

        carts.Setup(r => r.FindByUserId(cart.UserId)).ReturnsAsync(cart);
        variants.Setup(r => r.FindById(variant.Id)).ReturnsAsync(variant);
        products.Setup(r => r.FindById(product.Id)).ReturnsAsync(product);

        CartItem? stored = null;
        cartItems.Setup(r => r.Create(It.IsAny<CartItem>()))
            .Callback<CartItem>(item => stored = item)
            .ReturnsAsync((CartItem item) => item);

        var service = new CartService(
            carts.Object, cartItems.Object, variants.Object, products.Object, Mock.Of<IUsersRepository>());

        await service.AddItem(new AddCartItemParams
        {
            UserId = cart.UserId,
            ProductVariantId = variant.Id,
            Quantity = 2,
            CreatedById = "customer",
        });

        return Assert.IsType<CartItem>(stored);
    }

    [Fact]
    public async Task AddItem_prices_the_line_from_the_variant()
    {
        var line = await AddToCart(variantPrice: 12_500m, productPrice: 10_000m);

        Assert.Equal(12_500m, line.UnitPrice);
    }

    [Fact]
    public async Task AddItem_falls_back_to_the_product_price_when_the_variant_has_none()
    {
        var line = await AddToCart(variantPrice: null, productPrice: 10_000m);

        Assert.Equal(10_000m, line.UnitPrice);
    }
}
