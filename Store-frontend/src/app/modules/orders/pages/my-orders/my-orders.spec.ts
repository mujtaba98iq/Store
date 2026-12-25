import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '@app/core/interceptors/error-interceptor';
import { Order } from '@app/core/models/interfaces/order';
import { AuthStore } from '@app/core/services/common/auth-store';
import { ToastService } from '@app/core/services/common/toast';
import { order, orderItem, tokenFor } from '../../testing/order-fixtures';
import { MyOrders } from './my-orders';

describe('MyOrders', () => {
  let fixture: ComponentFixture<MyOrders>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const render = async () => {
    await Promise.resolve();
    fixture.detectChanges();
  };

  const pendingReads = () => {
    fixture.detectChanges();
    return http.match((request) => request.url === '/api/orders/me' && request.method === 'GET');
  };

  const flushOrders = async (data: readonly Order[], totalCount = data.length) => {
    const latest = pendingReads().at(-1);
    latest?.flush({ data, totalCount });
    await render();
    return latest;
  };

  const pill = (label: string) =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('.pill')).find(
      (button) => button.textContent?.trim() === label,
    );

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [MyOrders],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    fixture = TestBed.createComponent(MyOrders);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    // The cart store fetches on sign-in; it is not what these tests are about.
    http.match('/api/carts/me');
    http.verify({ ignoreCancelled: true });
    TestBed.inject(ToastService).clear();
    localStorage.clear();
  });

  it('asks for the first page of every status', async () => {
    const request = await flushOrders([]);

    expect(request?.request.params.get('Page')).toBe('1');
    expect(request?.request.params.has('Status')).toBe(false);
  });

  it('renders a card per order with its number, status, item count and total', async () => {
    await flushOrders([
      order(),
      order({
        id: 'o2',
        orderNumber: 'ORD-20260920-00118XYZ',
        status: 'Delivered',
        items: [orderItem({ productName: 'Serum', quantity: 3, totalAmount: 120 })],
        totalAmount: 120,
      }),
    ]);

    const cards = element.querySelectorAll('.order-card');
    expect(cards.length).toBe(2);

    expect(cards[0].querySelector('.order-card__number')?.textContent?.trim()).toBe(
      'ORD-20260924-00125ABC',
    );
    expect(cards[0].querySelector('app-order-status')?.textContent?.trim()).toBe('Processing');
    expect(cards[0].querySelector('.order-card__preview')?.textContent?.trim()).toBe(
      'iPhone 17, AirPods',
    );
    expect(cards[0].querySelector('.order-card__total')?.textContent?.trim()).toBe('$840.00');

    // Units, not lines: three of one serum is three items.
    expect(cards[1].querySelector('.order-card__meta')?.textContent).toContain('3 items');
    expect(cards[1].querySelector('a')?.getAttribute('href')).toBe('/orders/o2');
  });

  it('sends the chosen status to the API and goes back to page one', async () => {
    await flushOrders([order()], 25);

    element.querySelector<HTMLButtonElement>('[aria-label="Page 2"]')?.click();
    const second = await flushOrders([order()], 25);
    expect(second?.request.params.get('Page')).toBe('2');

    pill('Delivered')?.click();
    const filtered = await flushOrders([]);

    expect(filtered?.request.params.get('Status')).toBe('Delivered');
    expect(filtered?.request.params.get('Page')).toBe('1');
    expect(element.querySelector('.empty__title')?.textContent?.trim()).toBe(
      'No delivered orders.',
    );
  });

  it('says so when the shopper has no orders at all', async () => {
    await flushOrders([]);

    expect(element.querySelector('.empty__title')?.textContent?.trim()).toBe(
      'You have not placed an order yet.',
    );
  });

  it('reports a failed read with a retry', async () => {
    pendingReads()
      .at(-1)
      ?.flush({ message: 'Database unavailable' }, { status: 500, statusText: 'Error' });
    await render();

    expect(element.querySelector('.notice')?.textContent).toContain('Database unavailable');

    element.querySelector<HTMLButtonElement>('.notice button')?.click();
    await flushOrders([order()]);

    expect(element.querySelectorAll('.order-card').length).toBe(1);
  });
});
