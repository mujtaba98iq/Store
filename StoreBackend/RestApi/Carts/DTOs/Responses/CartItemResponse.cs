namespace RestApi.Carts;

public class CartItemResponse
{
    public required string Id { get; set; }
    public required string CartId { get; set; }
    public required string ProductVariantId { get; set; }

    /// <summary>
    /// The product the variant belongs to, and how the line reads: carried here so a
    /// cart does not have to fetch the catalogue to label its own rows.
    ///
    /// Unlike <see cref="Orders.OrderItemResponse"/> these are not snapshots. A cart is
    /// live - it is what the customer is still deciding about - so a product renamed
    /// today reads with its new name here, while an order keeps what it was placed
    /// against. Null only when the variant behind the line is gone.
    /// </summary>
    public string? ProductId { get; set; }
    public string? ProductName { get; set; }
    public string? Sku { get; set; }

    public required int Quantity { get; set; }
    public required decimal UnitPrice { get; set; }

    /// <summary>
    /// Quantity * UnitPrice. Exposed so clients never have to compute it themselves.
    /// </summary>
    public required decimal Subtotal { get; set; }

    public required DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
