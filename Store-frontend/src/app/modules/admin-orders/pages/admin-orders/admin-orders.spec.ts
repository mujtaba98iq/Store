import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '@app/core/interceptors/error-interceptor';
import { Order } from '@app/core/models/interfaces/order';
import { ToastService } from '@app/core/services/common/toast';
import { order, orderItem } from '../../../orders/testing/order-fixtures';
import { AdminOrders } from './admin-orders';

/** Read on load, before any test has pinned another zone. */
const ORIGINAL_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe('AdminOrders', () => {
  let fixture: ComponentFixture<AdminOrders>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const pendingReads = () => {
    fixture.detectChanges();
    return http.match((request) => request.url === '/api/orders' && request.method === 'GET');
  };

  const render = async () => {
    await Promise.resolve();
    fixture.detectChanges();
  };

  const flushOrders = async (data: readonly Order[], totalCount = data.length) => {
    const reads = pendingReads();
    const latest = reads.at(-1);
    latest?.flush({ data, totalCount });
    await render();
    return latest;
  };

  /** Moves the fake clock on, after letting what was typed reach the debounce. */
  const wait = async (milliseconds: number) => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(milliseconds);
  };

  /** Lets the typing debounce run out, then answers what it asked for. */
  const flushAfterTyping = async (data: readonly Order[], totalCount = data.length) => {
    await wait(300);
    return flushOrders(data, totalCount);
  };

  const enter = (selector: string, value: string, event = 'input') => {
    const control = element.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    control.value = value;
    control.dispatchEvent(new Event(event));
  };

  const paramsOf = (request: Awaited<ReturnType<typeof flushOrders>>) => {
    const params = request!.request.params;
    return Object.fromEntries(params.keys().map((key) => [key, params.get(key)]));
  };

  const DEFAULT_PARAMS = {
    Page: '1',
    PageSize: '20',
    OrderBy: 'CreatedAt',
    OrderByDirection: 'Desc',
  };

  const texts = (selector: string) =>
    Array.from(element.querySelectorAll(selector)).map((node) => node.textContent?.trim());

  beforeEach(async () => {
    // A fixed zone, three hours ahead all year, so a date sent as UTC midnight
    // fails here even on a machine that runs on UTC.
    vi.stubEnv('TZ', 'Asia/Baghdad');
    vi.useFakeTimers();

    await TestBed.configureTestingModule({
      imports: [AdminOrders],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminOrders);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    // Restored first, so that a failing `verify` cannot skip it. Spec files share a
    // worker, and on Windows deleting TZ does not bring the machine's zone back,
    // so it is set by name before the variable is put back as it was.
    vi.useRealTimers();
    vi.stubEnv('TZ', ORIGINAL_TIME_ZONE);
    vi.unstubAllEnvs();

    http.verify({ ignoreCancelled: true });
    TestBed.inject(ToastService).clear();
  });

  it('asks for twenty orders, newest first, and nothing else', async () => {
    const request = await flushOrders([]);

    expect(paramsOf(request)).toEqual(DEFAULT_PARAMS);
  });

  it('renders a row per order with what staff need to read', async () => {
    const base = order();
    await flushOrders([
      order({
        payments: [
          { ...base.payments[0], id: 'p0', paymentStatus: 'Failed' },
          { ...base.payments[0], id: 'p1', paymentStatus: 'Paid' },
        ],
        shipment: {
          id: 's1',
          orderId: 'o1',
          trackingNumber: null,
          shippingProvider: null,
          status: 'Preparing',
          shippedAt: null,
          deliveredAt: null,
        },
      }),
      order({
        id: 'o2',
        orderNumber: 'ORD-2',
        status: 'Delivered',
        items: [orderItem({ quantity: 3 })],
        payments: [],
        totalAmount: 120,
      }),
    ]);

    expect(texts('.order-number')).toEqual(['ORD-20260924-00125ABC', 'ORD-2']);
    expect(texts('time')[0]).toBe('Sep 24, 2026');
    expect(texts('.recipient__name')[0]).toBe('Mujtaba Ibrahim');
    expect(texts('.recipient__phone')[0]).toBe('07701234567');
    expect(texts('td.table__count')).toEqual(['2', '$840.00', '3', '$120.00']);
    expect(texts('app-order-status')).toEqual(['Processing', 'Delivered']);
    expect(element.querySelectorAll('app-order-status')[1].className).toContain(
      'order-status--delivered',
    );
    // The latest attempt to pay, not the first.
    expect(texts('.payment')).toEqual(['Paid', '—']);
    expect(texts('.shipment')).toEqual(['Preparing', '—']);
  });

  it('links each row to its order', async () => {
    await flushOrders([order(), order({ id: 'o2' })]);

    expect(
      Array.from(element.querySelectorAll('tbody tr a')).map((a) => a.getAttribute('href')),
    ).toEqual(['/orders/o1', '/orders/o2']);
  });

  it('renders a dash for an order with no recorded address', async () => {
    await flushOrders([order({ shippingAddress: null })]);

    expect(texts('.recipient__name')).toEqual(['—']);
    expect(texts('.recipient__phone')).toEqual(['—']);
  });

  it('offers every order status and sends the chosen one', async () => {
    await flushOrders([]);

    expect(texts('#order-status option')).toEqual([
      'All',
      'Pending',
      'Confirmed',
      'Processing',
      'Shipped',
      'Delivered',
      'Cancelled',
    ]);

    enter('#order-status', 'Pending', 'change');
    const request = await flushOrders([]);

    expect(paramsOf(request)).toEqual({ ...DEFAULT_PARAMS, Status: 'Pending' });
  });

  it.each([
    ['#order-number', ' ORD-20260924-00125ABC ', 'OrderNumber', 'ORD-20260924-00125ABC'],
    ['#order-min', '10.5', 'MinTotalAmount', '10.5'],
    ['#order-max', '900', 'MaxTotalAmount', '900'],
    // The whole of the admin's day in Baghdad, as UTC instants.
    ['#order-from', '2026-09-01', 'CreatedFrom', '2026-08-31T21:00:00.000Z'],
    ['#order-to', '2026-09-30', 'CreatedTo', '2026-09-30T20:59:59.999Z'],
  ])('sends what is entered in %s', async (selector, typed, param, sent) => {
    await flushOrders([]);

    enter(selector, typed);
    const request = await flushAfterTyping([]);

    expect(paramsOf(request)).toEqual({ ...DEFAULT_PARAMS, [param]: sent });
  });

  it('sends one request for keystrokes less than 300 ms apart', async () => {
    await flushOrders([]);

    enter('#order-number', 'ORD');
    await wait(200);
    enter('#order-number', 'ORD-1');
    await wait(299);
    expect(pendingReads()).toEqual([]);

    await wait(1);
    const reads = pendingReads();
    expect(reads.map((read) => read.request.params.get('OrderNumber'))).toEqual(['ORD-1']);
    reads[0].flush({ data: [], totalCount: 0 });
  });

  it('does not count an amount it cannot send as a filter', async () => {
    await flushOrders([]);

    enter('#order-min', '-5');
    await wait(300);

    expect(pendingReads()).toEqual([]);
    expect(texts('.empty__title')).toEqual(['No orders yet.']);
    expect(element.querySelector<HTMLButtonElement>('.clear-filters')!.disabled).toBe(true);
  });

  it('asks for the chosen page, and goes back to page one when a filter changes', async () => {
    await flushOrders([order()], 45);
    expect(texts('.pager__page')).toEqual(['1', '2', '3']);

    element.querySelector<HTMLButtonElement>('[aria-label="Page 2"]')!.click();
    const second = await flushOrders([order()], 45);
    expect(second?.request.params.get('Page')).toBe('2');

    enter('#order-status', 'Shipped', 'change');
    const filtered = await flushOrders([order()], 45);
    expect(filtered?.request.params.get('Page')).toBe('1');
  });

  it('clears every filter and returns to the first page', async () => {
    await flushOrders([order()], 45);

    enter('#order-status', 'Pending', 'change');
    await flushOrders([order()], 45);
    enter('#order-number', 'ORD-1');
    enter('#order-from', '2026-09-01');
    enter('#order-to', '2026-09-30');
    enter('#order-min', '1');
    enter('#order-max', '2');
    await flushAfterTyping([order()], 45);
    element.querySelector<HTMLButtonElement>('[aria-label="Page 2"]')!.click();
    await flushOrders([order()], 45);

    element.querySelector<HTMLButtonElement>('.clear-filters')!.click();
    const request = await flushAfterTyping([]);

    expect(paramsOf(request)).toEqual(DEFAULT_PARAMS);
    for (const id of ['status', 'number', 'from', 'to', 'min', 'max']) {
      expect(element.querySelector<HTMLInputElement>(`#order-${id}`)!.value).toBe('');
    }
    expect(element.querySelector<HTMLButtonElement>('.clear-filters')!.disabled).toBe(true);
  });

  it('shows the empty state, worded for whether filters are on', async () => {
    await flushOrders([]);
    expect(texts('.empty__title')).toEqual(['No orders yet.']);
    expect(element.querySelector('table')).toBeNull();

    enter('#order-status', 'Cancelled', 'change');
    await flushOrders([]);
    expect(texts('.empty__title')).toEqual(['No orders match those filters.']);
  });

  it('shows the error from a failed read and recovers on retry', async () => {
    expect(element.querySelector('.notice')).toBeNull();

    pendingReads()
      .at(-1)!
      .flush({ message: 'Database unavailable' }, { status: 500, statusText: 'Error' });
    await render();

    expect(texts('.notice__title')).toEqual(['Database unavailable']);
    expect(element.querySelector('.empty')).toBeNull();
    // The page says it itself, so no toast on top.
    expect(TestBed.inject(ToastService).toasts()).toEqual([]);

    element.querySelector<HTMLButtonElement>('.notice button')!.click();
    await flushOrders([order()]);

    expect(element.querySelector('.notice')).toBeNull();
    expect(element.querySelectorAll('tbody tr').length).toBe(1);
  });
});
