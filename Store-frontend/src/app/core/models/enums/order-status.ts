/**
 * Mirrors `Domain.Orders.OrderStatus`, by name - the API renders the status as a
 * string, and the `Status` filter on the order listings accepts the same names.
 */
export const OrderStatus = {
  Pending: 'Pending',
  Confirmed: 'Confirmed',
  Processing: 'Processing',
  Shipped: 'Shipped',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

/**
 * The road an order travels when nothing goes wrong, in the order it travels it.
 * Cancelled is not on it: it is a way off the road, not a stop along it.
 */
export const ORDER_PROGRESS: readonly OrderStatus[] = [
  OrderStatus.Pending,
  OrderStatus.Confirmed,
  OrderStatus.Processing,
  OrderStatus.Shipped,
  OrderStatus.Delivered,
];

/**
 * The statuses a customer may still call an order off from. The API is what
 * enforces this - it refuses anything past Processing - so this only decides
 * whether the page offers a button that would otherwise just fail.
 */
export const CANCELLABLE_STATUSES: readonly string[] = [
  OrderStatus.Pending,
  OrderStatus.Confirmed,
  OrderStatus.Processing,
];
