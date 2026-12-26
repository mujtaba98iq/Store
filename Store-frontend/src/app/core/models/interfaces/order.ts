/**
 * Mirrors `RestApi.Orders.OrderItemResponse`.
 *
 * One line of an order. Unlike a cart line, everything here is a snapshot taken
 * at checkout: the name, the SKU and the price are what the customer agreed to,
 * not what the catalogue says today. Render these; never look the variant up.
 */
export interface OrderItem {
  readonly id: string;
  readonly orderId: string;
  /** A trace back to the catalogue, not a source for anything shown. */
  readonly productVariantId: string;
  readonly productName: string;
  readonly sku: string;
  /** What one unit was bought for. */
  readonly unitPrice: number;
  readonly quantity: number;
  /** Money off this line in particular, separate from the order-wide discount. */
  readonly discountAmount: number;
  /** `quantity * unitPrice - discountAmount`, as charged. */
  readonly totalAmount: number;
  readonly createdAt: string;
}

/**
 * Mirrors `RestApi.Orders.OrderShippingAddressResponse`.
 *
 * Where the order was sent, frozen at checkout. It is not the customer's address
 * book entry and must never be edited from here - the customer may have moved
 * since, and an order that already went out keeps saying where it went.
 */
export interface OrderShippingAddress {
  readonly id: string;
  readonly orderId: string;
  readonly fullName: string;
  readonly phoneNumber: string;
  readonly country: string;
  readonly city: string;
  readonly area: string | null;
  readonly street: string;
  readonly building: string;
}

/** Mirrors `RestApi.Payments.PaymentResponse`, as an order carries it. */
export interface OrderPayment {
  readonly id: string;
  readonly orderId: string;
  /** By name: `CashOnDelivery`, `Card`, `ZainCash`, ... */
  readonly paymentMethod: string;
  /** By name: `Pending`, `Paid`, `Failed`, ... */
  readonly paymentStatus: string;
  readonly amount: number;
  readonly transactionId: string | null;
  readonly paidAt: string | null;
  readonly createdAt: string;
}

/** Mirrors `RestApi.Shipments.ShipmentResponse`, as an order carries it. */
export interface OrderShipment {
  readonly id: string;
  readonly orderId: string;
  readonly trackingNumber: string | null;
  readonly shippingProvider: string | null;
  readonly status: string;
  readonly shippedAt: string | null;
  readonly deliveredAt: string | null;
}

/**
 * Mirrors `RestApi.Orders.OrderResponse`.
 *
 * Every amount here is the one the customer was billed, stored by the API rather
 * than re-summed from the lines - so the client shows them as they come and does
 * no arithmetic of its own.
 */
export interface Order {
  readonly id: string;
  readonly userId: string;
  /** The reference a customer quotes, e.g. `ORD-20260924-1A2B3C4D`. */
  readonly orderNumber: string;
  /** By name - see `OrderStatus`. Typed loosely so a status added later still renders. */
  readonly status: string;
  readonly items: readonly OrderItem[];
  /** Null only on an order placed before addresses were recorded. */
  readonly shippingAddress: OrderShippingAddress | null;
  /** Oldest first; a decline and the retry after it both appear. */
  readonly payments: readonly OrderPayment[];
  readonly shipment: OrderShipment | null;
  /** Lines on the order, not units across them. */
  readonly itemCount: number;
  readonly subtotal: number;
  readonly discountAmount: number;
  readonly couponCode: string | null;
  readonly shippingAmount: number;
  readonly totalAmount: number;
  readonly createdAt: string;
  readonly updatedAt: string | null;
  readonly createdById: string;
  readonly updatedById: string | null;
}

/** Units across every line - three of one serum is three items, not one. */
export function unitCount(order: Order): number {
  return order.items.reduce((total, item) => total + item.quantity, 0);
}

/**
 * Mirrors `RestApi.Orders.ShippingAddressRequest`. The order copies it, so it is
 * sent in full with every checkout rather than referenced by an id.
 */
export interface ShippingAddressBody {
  readonly fullName: string;
  readonly phoneNumber: string;
  readonly country: string;
  readonly city: string;
  /** Optional: not every address is given with a district. */
  readonly area: string | null;
  readonly street: string;
  readonly building: string;
}

/**
 * Mirrors `RestApi.Orders.CheckoutRequest`. There are no lines here: the API
 * turns the caller's cart into the order, at the prices the cart holds.
 */
export interface CheckoutBody {
  readonly shippingAddress: ShippingAddressBody;
  /** Numeric - see `PaymentMethod`. */
  readonly paymentMethod: number;
  /** A code, never an amount: the API works out what comes off. */
  readonly couponCode: string | null;
  readonly shippingAmount: number;
}

/**
 * Mirrors the query string bound to `Domain.Orders.OrderFilters` on
 * `GET /orders/me`. The API overwrites the user id with the caller's own, so
 * there is no way to ask this endpoint for anyone else's orders.
 */
export interface MyOrdersQuery {
  readonly page: number;
  readonly pageSize: number;
  /** Empty means every status. */
  readonly status: string;
}
