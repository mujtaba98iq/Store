import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { OrderStatus } from '@app/core/models/enums/order-status';
import { Order } from '@app/core/models/interfaces/order';
import { AdminOrdersQuery, ApiOrdersService } from '@app/core/services/api/orders';
import { describeError } from '@app/core/utils/api-error';

const PAGE_SIZE = 20;
const TYPING_DEBOUNCE_MS = 300;

const NEWEST_FIRST: Pick<AdminOrdersQuery, 'orderBy' | 'orderByDirection'> = {
  orderBy: 'CreatedAt',
  orderByDirection: 'Desc',
};

/** The boxes the admin types into, already in the shape the API takes. */
type TypedFilters = Pick<
  AdminOrdersQuery,
  'orderNumber' | 'createdFrom' | 'createdTo' | 'minTotalAmount' | 'maxTotalAmount'
>;

const NO_TYPED_FILTERS: TypedFilters = {
  orderNumber: '',
  createdFrom: '',
  createdTo: '',
  minTotalAmount: null,
  maxTotalAmount: null,
};

function sameTypedFilters(left: TypedFilters, right: TypedFilters): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** A blank box, or anything that is not an amount at or above zero, is no bound. */
function toAmount(raw: string): number | null {
  const value = Number(raw.trim());
  return raw.trim() && Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * A date input's `yyyy-mm-dd` as the UTC instant of that moment on the admin's own
 * calendar day. The API stores `createdAt` in UTC, so a bare date would cut the day
 * at UTC midnight, and stop at the very start of the "to" day.
 */
function toInstant(day: string, time: string): string {
  // Without an offset, a date-time string is read as local time.
  const instant = new Date(`${day}T${time}`);
  return day && !Number.isNaN(instant.getTime()) ? instant.toISOString() : '';
}

/**
 * The admin order listing's state: the filters chosen, the sort and the page.
 * Page-scoped, so a fresh visit starts unfiltered.
 */
@Injectable()
export class AdminOrdersStore {
  private readonly api = inject(ApiOrdersService);

  readonly statuses: readonly string[] = Object.values(OrderStatus);

  readonly status = signal('');
  readonly orderNumberInput = signal('');
  readonly fromInput = signal('');
  readonly toInput = signal('');
  readonly minInput = signal('');
  readonly maxInput = signal('');
  readonly sort = signal(NEWEST_FIRST);

  private readonly typed = computed<TypedFilters>(() => ({
    orderNumber: this.orderNumberInput().trim(),
    createdFrom: toInstant(this.fromInput(), '00:00:00.000'),
    createdTo: toInstant(this.toInput(), '23:59:59.999'),
    minTotalAmount: toAmount(this.minInput()),
    maxTotalAmount: toAmount(this.maxInput()),
  }));

  /** Debounced so typing does not fire a request per keystroke. */
  private readonly filters = toSignal(
    toObservable(this.typed).pipe(
      debounceTime(TYPING_DEBOUNCE_MS),
      distinctUntilChanged(sameTypedFilters),
    ),
    { initialValue: NO_TYPED_FILTERS, equal: sameTypedFilters },
  );

  /** Writable for the pager, but any filter or sort change goes back to page 1. */
  readonly page = linkedSignal<string, number>({
    source: () => JSON.stringify([this.filters(), this.status(), this.sort()]),
    computation: () => 1,
  });

  private readonly query = computed<AdminOrdersQuery>(() => ({
    page: this.page(),
    pageSize: PAGE_SIZE,
    status: this.status(),
    ...this.filters(),
    ...this.sort(),
  }));

  private readonly orders = this.api.list(this.query);

  readonly isLoading = computed(() => this.orders.isLoading());

  // Reading value() on a failed resource rethrows, so gate every read.
  readonly items = computed<readonly Order[]>(() =>
    this.orders.hasValue() ? (this.orders.value()?.data ?? []) : [],
  );
  readonly totalCount = computed(() =>
    this.orders.hasValue() ? (this.orders.value()?.totalCount ?? 0) : 0,
  );
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / PAGE_SIZE)));
  readonly errorMessage = computed(() => describeError(this.orders.error()));

  /** Judged by what is sent: a box holding something unusable filters nothing. */
  readonly hasFilters = computed(() => {
    const query = this.query();
    return (
      !!(query.status || query.orderNumber || query.createdFrom || query.createdTo) ||
      query.minTotalAmount !== null ||
      query.maxTotalAmount !== null
    );
  });

  clearFilters(): void {
    this.status.set('');
    this.orderNumberInput.set('');
    this.fromInput.set('');
    this.toInput.set('');
    this.minInput.set('');
    this.maxInput.set('');
  }

  goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.totalPages()));
  }

  reload(): void {
    this.orders.reload();
  }
}
