import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { errorInterceptor } from '@app/core/interceptors/error-interceptor';
import { Order } from '@app/core/models/interfaces/order';
import { AuthStore } from '@app/core/services/common/auth-store';
import { ToastService } from '@app/core/services/common/toast';
import { order, tokenFor } from '../../testing/order-fixtures';
import { OrderDetails } from './order-details';

describe('OrderDetails', () => {
  let fixture: ComponentFixture<OrderDetails>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let toasts: ToastService;

  const text = (selector: string) => element.querySelector(selector)?.textContent?.trim();

  const render = async () => {
    await Promise.resolve();
    fixture.detectChanges();
  };

  const flushOrder = async (result: Order) => {
    fixture.detectChanges();
    http.expectOne({ url: '/api/orders/o1', method: 'GET' }).flush(result);
    await render();
  };

  const buttonLabelled = (label: string, scope = 'button') =>
    Array.from(element.querySelectorAll<HTMLButtonElement>(scope)).find(
      (button) => button.textContent?.trim() === label,
    );

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [OrderDetails],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'o1' })) } },
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
    TestBed.inject(AuthStore).set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    fixture = TestBed.createComponent(OrderDetails);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    http.match('/api/carts/me');
    http.verify({ ignoreCancelled: true });
    toasts.clear();
    localStorage.clear();
  });

  it('shows the lines at the prices they were bought for', async () => {
    await flushOrder(order());

    expect(text('.page__title')).toBe('ORD-20260924-00125ABC');
    const names = Array.from(element.querySelectorAll('.item__name')).map((node) =>
      node.textContent?.trim(),
    );
    expect(names).toEqual(['iPhone 17', 'AirPods']);
    expect(text('.item__sku')).toBe('SKU: IP17-256-BLK');
    expect(text('.item__unit')).toBe('$800.00 × 1');
  });

  it('shows the amounts the API billed, with the coupon behind the discount', async () => {
    // Deliberately not 850 - 20 + 10, so a total worked out in the browser shows up.
    await flushOrder(order({ totalAmount: 845 }));

    const rows = Array.from(element.querySelectorAll('.summary__rows:first-of-type .summary__row'));
    const cell = (row: Element, tag: string) =>
      row.querySelector(tag)?.textContent?.replace(/\s+/g, ' ').trim();
    const read = rows.map((row) => `${cell(row, 'dt')} ${cell(row, 'dd')}`);

    expect(read).toEqual([
      'Subtotal $850.00',
      'Discount SAVE20 −$20.00',
      'Shipping $10.00',
      'Total $845.00',
    ]);
    expect(element.querySelector('.summary__payment')?.textContent).toContain('Cash on delivery');
  });

  it('ticks every stop up to the current status', async () => {
    await flushOrder(order({ status: 'Processing' }));

    const done = Array.from(element.querySelectorAll('.step--done .step__label')).map((node) =>
      node.textContent?.trim(),
    );
    expect(done).toEqual(['Placed', 'Confirmed']);
    expect(text('.step--current .step__label')).toBe('Processing');
    expect(element.querySelectorAll('.step:not(.step--done):not(.step--current)').length).toBe(2);
  });

  it('shows the shipping address as a read-only snapshot', async () => {
    await flushOrder(order());

    const address = text('.address') ?? '';
    expect(address).toContain('Mujtaba Ibrahim');
    expect(address).toContain('Baghdad, Iraq');
    expect(address).toContain('Area: Karrada');
    expect(buttonLabelled('Edit')).toBeUndefined();
    const card = element.querySelector('.address')!.closest('.card')!;
    expect(
      card.querySelectorAll('input, textarea, select, button, a, [contenteditable]').length,
    ).toBe(0);
  });

  it('cancels after confirmation and shows the order the API answered with', async () => {
    await flushOrder(order({ status: 'Pending' }));

    buttonLabelled('Cancel order')?.click();
    await render();
    buttonLabelled('Cancel order', '.confirm__actions button')?.click();
    await render();

    http
      .expectOne({ url: '/api/orders/o1/cancel', method: 'POST' })
      .flush(order({ status: 'Cancelled' }));
    await render();

    expect(text('app-order-status')).toBe('Cancelled');
    expect(element.querySelector('.cancelled')).not.toBeNull();
    expect(buttonLabelled('Cancel order')).toBeUndefined();
    expect(toasts.toasts().at(-1)?.message).toContain('has been cancelled');
  });

  it('does not offer to cancel an order that has shipped', async () => {
    await flushOrder(order({ status: 'Shipped' }));

    expect(buttonLabelled('Cancel order')).toBeUndefined();
  });

  it('reports someone else’s order as not found', async () => {
    fixture.detectChanges();
    http.expectOne('/api/orders/o1').flush(null, { status: 403, statusText: 'Forbidden' });
    await render();

    expect(text('.page__title')).toBe('Order not found');
    expect(element.querySelector('.notice')).toBeNull();
  });
});
