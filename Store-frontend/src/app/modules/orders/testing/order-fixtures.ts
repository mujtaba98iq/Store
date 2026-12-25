import { Order, OrderItem } from '@app/core/models/interfaces/order';

/** An unsigned token - the client only ever reads the claims. */
export function tokenFor(email: string, role = 'User'): string {
  const claim = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress';
  const payload = btoa(JSON.stringify({ [claim]: email, role, exp: 4102444800 }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${payload}.signature`;
}

export function orderItem(overrides: Partial<OrderItem> = {}): OrderItem {
  return {
    id: 'oi1',
    orderId: 'o1',
    productVariantId: 'v1',
    productName: 'iPhone 17',
    sku: 'IP17-256-BLK',
    unitPrice: 800,
    quantity: 1,
    discountAmount: 0,
    totalAmount: 800,
    createdAt: '2026-09-24T10:00:00Z',
    ...overrides,
  };
}

/** The example order from the spec: an iPhone and AirPods, $20 off, $10 shipping. */
export function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    userId: 'u1',
    orderNumber: 'ORD-20260924-00125ABC',
    status: 'Processing',
    items: [
      orderItem(),
      orderItem({
        id: 'oi2',
        productVariantId: 'v2',
        productName: 'AirPods',
        sku: 'AP4-WHT',
        unitPrice: 50,
        totalAmount: 50,
      }),
    ],
    shippingAddress: {
      id: 'sa1',
      orderId: 'o1',
      fullName: 'Mujtaba Ibrahim',
      phoneNumber: '07701234567',
      country: 'Iraq',
      city: 'Baghdad',
      area: 'Karrada',
      street: '10',
      building: '20',
    },
    payments: [
      {
        id: 'p1',
        orderId: 'o1',
        paymentMethod: 'CashOnDelivery',
        paymentStatus: 'Pending',
        amount: 840,
        transactionId: null,
        paidAt: null,
        createdAt: '2026-09-24T10:00:00Z',
      },
    ],
    shipment: null,
    itemCount: 2,
    subtotal: 850,
    discountAmount: 20,
    couponCode: 'SAVE20',
    shippingAmount: 10,
    totalAmount: 840,
    createdAt: '2026-09-24T10:00:00Z',
    updatedAt: null,
    createdById: 'u1',
    updatedById: null,
    ...overrides,
  };
}
