import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { OrderStatus } from '@app/core/models/enums/order-status';
import { MyOrdersQuery, Order } from '@app/core/models/interfaces/order';
import { ApiOrdersService } from '@app/core/services/api/orders';
import { describeError } from '@app/core/utils/api-error';

const PAGE_SIZE = 10;

/** How many product names a card spells out before it says "and N more". */
const NAMES_SHOWN = 2;

export interface StatusFilter {
  readonly label: string;
  /** Empty is the "All" pill: the filter is left off the request. */
  readonly value: string;
}

export const STATUS_FILTERS: readonly StatusFilter[] = [
  { label: 'All', value: '' },
  ...Object.values(OrderStatus).map((status) => ({ label: status, value: status })),
];

/**
 * One card of the history: the order as the API sent it, plus the two things a
 * card says about it that the API does not spell out.
 */
export interface OrderCard {
  readonly order: Order;
  /** Units across every line - three of one serum is three items, not one. */
  readonly unitCount: number;
  /** What was bought, in a few words: "Serum, Toner and 2 more". */
  readonly itemsPreview: string;
}

function previewOf(order: Order): string {
  const names = order.items.map((item) => item.productName);
  const shown = names.slice(0, NAMES_SHOWN).join(', ');
  const rest = names.length - NAMES_SHOWN;

  return rest > 0 ? `${shown} and ${rest} more` : shown;
}

/**
 * The shopper's order history: which status they are looking at and which page.
 * Page-scoped, so a fresh visit starts on every order, newest first - the API's
 * default ordering, which is the one a history wants.
 */
@Injectable()
export class MyOrdersStore {
  private readonly api = inject(ApiOrdersService);

  readonly statusFilters = STATUS_FILTERS;
  readonly pageSize = PAGE_SIZE;

  readonly status = signal('');

  /** Writable for the pager, but choosing another status goes back to page 1. */
  readonly page = linkedSignal<string, number>({
    source: this.status,
    computation: () => 1,
  });

  private readonly query = computed<MyOrdersQuery>(() => ({
    page: this.page(),
    pageSize: PAGE_SIZE,
    status: this.status(),
  }));

  private readonly orders = this.api.mine(this.query);

  readonly isLoading = computed(() => this.orders.isLoading());

  // Reading value() on a failed resource rethrows, so gate every read.
  readonly cards = computed<readonly OrderCard[]>(() =>
    (this.orders.hasValue() ? (this.orders.value()?.data ?? []) : []).map((order) => ({
      order,
      unitCount: order.items.reduce((total, item) => total + item.quantity, 0),
      itemsPreview: previewOf(order),
    })),
  );
  readonly totalCount = computed(() =>
    this.orders.hasValue() ? (this.orders.value()?.totalCount ?? 0) : 0,
  );
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly errorMessage = computed(() => describeError(this.orders.error()));

  /** Nothing has come back yet, so "no orders" is not yet known to be true. */
  readonly isLoaded = computed(() => this.orders.hasValue());

  setStatus(status: string): void {
    this.status.set(status);
  }

  goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.totalPages()));
  }

  reload(): void {
    this.orders.reload();
  }
}
