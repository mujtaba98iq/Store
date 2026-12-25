/**
 * Mirrors `Domain.Payments.PaymentMethod`. Sent as a number - the API binds enums
 * in a request body by value, not by name - while responses carry the name.
 */
export const PaymentMethod = {
  CashOnDelivery: 1,
  Card: 2,
  ZainCash: 3,
  FastPay: 4,
  BankTransfer: 5,
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
