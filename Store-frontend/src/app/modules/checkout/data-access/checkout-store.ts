import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { EMPTY, Observable, catchError, finalize, tap } from 'rxjs';
import { PaymentMethod } from '@app/core/models/enums/payment-method';
import {
  MyOrdersQuery,
  Order,
  OrderShippingAddress,
  ShippingAddressBody,
} from '@app/core/models/interfaces/order';
import { ApiOrdersService } from '@app/core/services/api/orders';
import { CartStore } from '@app/core/services/common/cart-store';
import { ToastService } from '@app/core/services/common/toast';
import { FieldErrors, fieldErrors } from '@app/core/utils/api-error';

/** Picks the "use a new address" option rather than one from a past order. */
export const NEW_ADDRESS = 'new';

/**
 * How far back the address picker looks. The shop keeps no address book, so the
 * places a shopper has had things sent before are the addresses it can offer.
 */
const RECENT_ORDERS: MyOrdersQuery = { page: 1, pageSize: 20, status: '' };

/** At most this many past addresses are offered, most recent first. */
const MAX_SAVED_ADDRESSES = 3;

/**
 * Carriage on top of the goods. The API still takes this from the caller - no
 * shipping rates are worked out anywhere yet - so until they are, checkout does
 * not charge any rather than inventing a figure here.
 */
const SHIPPING_AMOUNT = 0;

export interface SavedAddress {
  /** Identifies the address by its contents, so two orders to one door are one option. */
  readonly key: string;
  readonly address: ShippingAddressBody;
}

function toBody(address: OrderShippingAddress): ShippingAddressBody {
  const { fullName, phoneNumber, country, city, area, street, building } = address;
  return { fullName, phoneNumber, country, city, area, street, building };
}

function keyOf(address: ShippingAddressBody): string {
  return [
    address.fullName,
    address.phoneNumber,
    address.country,
    address.city,
    address.area ?? '',
    address.street,
    address.building,
  ]
    .map((part) => part.trim().toLowerCase())
    .join('|');
}

/**
 * The checkout page's state: the cart being bought, where it is going, and the
 * order being placed.
 *
 * The cart itself stays in `CartStore` - the header counts the same lines, and
 * placing the order empties it on the server, so the shared copy is what has to
 * be refreshed afterwards.
 */
@Injectable()
export class CheckoutStore {
  private readonly api = inject(ApiOrdersService);
  private readonly cart = inject(CartStore);
  private readonly toasts = inject(ToastService);

  readonly items = this.cart.items;
  readonly unitCount = this.cart.unitCount;
  readonly subtotal = this.cart.totalAmount;
  readonly isCartLoaded = this.cart.isLoaded;
  readonly isCartEmpty = this.cart.isEmpty;
  readonly cartError = this.cart.errorMessage;

  readonly shippingAmount = SHIPPING_AMOUNT;

  /**
   * A preview of what the order will come to. The API prices the order itself,
   * from the cart it holds, and the order page shows what it actually billed.
   */
  readonly total = computed(() => this.subtotal() + SHIPPING_AMOUNT);

  // A failed read only means there is nothing to suggest, so it is never shown -
  // the shopper can still type an address in.
  private readonly history = this.api.mine(signal(RECENT_ORDERS).asReadonly());

  readonly isLoadingAddresses = computed(() => this.history.isLoading());

  readonly savedAddresses = computed<readonly SavedAddress[]>(() => {
    const orders = this.history.hasValue() ? (this.history.value()?.data ?? []) : [];
    const seen = new Map<string, SavedAddress>();

    for (const order of orders) {
      if (!order.shippingAddress) {
        continue;
      }

      const address = toBody(order.shippingAddress);
      const key = keyOf(address);
      if (!seen.has(key)) {
        seen.set(key, { key, address });
      }
    }

    return [...seen.values()].slice(0, MAX_SAVED_ADDRESSES);
  });

  /**
   * The address the order will go to. Starts on the most recent one used and
   * holds the shopper's own choice, including a choice of "a new address".
   */
  readonly selectedAddressKey = linkedSignal<readonly SavedAddress[], string>({
    source: this.savedAddresses,
    computation: (saved, previous) => {
      const kept =
        previous?.value === NEW_ADDRESS
          ? previous.source.length > 0
          : saved.some((option) => option.key === previous?.value);
      return kept && previous ? previous.value : (saved[0]?.key ?? NEW_ADDRESS);
    },
  });

  readonly usesNewAddress = computed(() => this.selectedAddressKey() === NEW_ADDRESS);

  readonly selectedAddress = computed<ShippingAddressBody | null>(
    () =>
      this.savedAddresses().find((option) => option.key === this.selectedAddressKey())?.address ??
      null,
  );

  /** Whether the list of addresses is open, or only the chosen one is shown. */
  readonly isChoosingAddress = signal(false);

  private readonly placingState = signal(false);
  private readonly fieldErrorState = signal<FieldErrors>({});

  readonly isPlacing = this.placingState.asReadonly();
  readonly serverFields = this.fieldErrorState.asReadonly();

  readonly canPlaceOrder = computed(
    () => this.isCartLoaded() && !this.isCartEmpty() && !this.placingState(),
  );

  chooseAddress(key: string): void {
    this.selectedAddressKey.set(key);
    this.fieldErrorState.set({});

    // A saved address is complete, so picking one closes the list; the form for
    // a new one stays open underneath it.
    if (key !== NEW_ADDRESS) {
      this.isChoosingAddress.set(false);
    }
  }

  changeAddress(): void {
    this.isChoosingAddress.set(true);
  }

  /**
   * Places the order and emits it. The cart is refetched afterwards, because the
   * API emptied it and the header badge still counts the old lines.
   *
   * A refusal emits nothing. Per-field messages land in `serverFields` for the
   * form; anything else was already reported by `errorInterceptor`.
   */
  placeOrder(shippingAddress: ShippingAddressBody): Observable<Order> {
    if (!this.canPlaceOrder()) {
      return EMPTY;
    }

    this.placingState.set(true);
    this.fieldErrorState.set({});

    return this.api
      .checkout({
        shippingAddress,
        // The only method on offer until the payment step exists.
        paymentMethod: PaymentMethod.CashOnDelivery,
        couponCode: null,
        shippingAmount: SHIPPING_AMOUNT,
      })
      .pipe(
        tap((order) => {
          this.cart.load();
          this.toasts.success(`Order ${order.orderNumber} placed. Thank you!`);
        }),
        catchError((error: unknown) => {
          this.fieldErrorState.set(fieldErrors(error));
          return EMPTY;
        }),
        finalize(() => this.placingState.set(false)),
      );
  }
}
