import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { errorInterceptor } from '@app/core/interceptors/error-interceptor';
import { Cart as CartModel } from '@app/core/models/interfaces/cart';
import { CheckoutBody, Order } from '@app/core/models/interfaces/order';
import { AuthStore } from '@app/core/services/common/auth-store';
import { ToastService } from '@app/core/services/common/toast';
import { order, tokenFor } from '../../../orders/testing/order-fixtures';
import { Checkout } from './checkout';

function cart(lines = 1): CartModel {
  const items = Array.from({ length: lines }, (_, index) => ({
    id: `ci${index + 1}`,
    cartId: 'c1',
    productVariantId: `v${index + 1}`,
    productId: `p${index + 1}`,
    productName: index === 0 ? 'iPhone 17' : 'AirPods',
    sku: index === 0 ? 'IP17-256-BLK' : 'AP4-WHT',
    quantity: 1,
    unitPrice: index === 0 ? 800 : 50,
    subtotal: index === 0 ? 800 : 50,
    createdAt: '2026-09-24T10:00:00Z',
    updatedAt: null,
  }));

  return {
    id: 'c1',
    userId: 'u1',
    items,
    itemCount: items.length,
    totalAmount: items.reduce((total, item) => total + item.subtotal, 0),
    createdAt: '2026-09-24T10:00:00Z',
    updatedAt: null,
    createdById: 'u1',
    updatedById: null,
  };
}

describe('Checkout', () => {
  let fixture: ComponentFixture<Checkout>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  const render = async () => {
    await Promise.resolve();
    fixture.detectChanges();
  };

  /** Answers the cart read and the address history, then renders. */
  const start = async (options: { cart?: CartModel; history?: readonly Order[] } = {}) => {
    fixture.detectChanges();
    http.expectOne({ url: '/api/carts/me', method: 'GET' }).flush(options.cart ?? cart(2));
    const history = options.history ?? [];
    http
      .expectOne((request) => request.url === '/api/orders/me')
      .flush({ data: history, totalCount: history.length });
    await render();
  };

  const placeOrderButton = () =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Place order',
    );

  const type = (name: string, value: string) => {
    const input = element.querySelector<HTMLInputElement>(`#address-${name}`);
    if (!input) {
      throw new Error(`No input for ${name}`);
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  const checkoutRequest = () => http.expectOne({ url: '/api/orders/checkout', method: 'POST' });

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [Checkout],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(AuthStore).set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    fixture = TestBed.createComponent(Checkout);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    TestBed.inject(ToastService).clear();
    localStorage.clear();
  });

  it('lists the cart and what it comes to', async () => {
    await start();

    const names = Array.from(element.querySelectorAll('.item__name')).map((node) =>
      node.textContent?.trim(),
    );
    expect(names).toEqual(['iPhone 17', 'AirPods']);
    expect(element.querySelector('.summary__row--total dd')?.textContent?.trim()).toBe('$850.00');
  });

  it('sends nothing until the new address is complete', async () => {
    await start();

    placeOrderButton()?.click();
    await render();

    http.expectNone('/api/orders/checkout');
    expect(element.querySelectorAll('.form__hint--error').length).toBeGreaterThan(0);
  });

  it('places the order with the typed address and opens it', async () => {
    await start();

    type('fullName', '  Mujtaba Ibrahim ');
    type('phoneNumber', '07701234567');
    type('city', 'Baghdad');
    type('street', '10');
    type('building', '20');
    placeOrderButton()?.click();
    await render();

    const request = checkoutRequest();
    const body = request.request.body as CheckoutBody;
    expect(body).toEqual({
      shippingAddress: {
        fullName: 'Mujtaba Ibrahim',
        phoneNumber: '07701234567',
        country: 'Iraq',
        city: 'Baghdad',
        // A blank optional box is sent as "none", not as an empty string.
        area: null,
        street: '10',
        building: '20',
      },
      paymentMethod: 1,
      couponCode: null,
      shippingAmount: 0,
    });

    request.flush(order({ id: 'o9' }));
    await render();

    expect(navigate).toHaveBeenCalledWith(['/orders', 'o9']);
    // The API emptied the cart, so the shared copy is fetched again.
    http.expectOne({ url: '/api/carts/me', method: 'GET' }).flush(cart(0));
  });

  it('starts on the most recent address used and sends it as it was', async () => {
    await start({ history: [order(), order({ id: 'o2' })] });

    expect(element.querySelector('app-address-form')).toBeNull();
    expect(element.querySelector('.address')?.textContent).toContain('Mujtaba Ibrahim');

    placeOrderButton()?.click();
    await render();

    const body = checkoutRequest().request.body as CheckoutBody;
    expect(body.shippingAddress).toEqual({
      fullName: 'Mujtaba Ibrahim',
      phoneNumber: '07701234567',
      country: 'Iraq',
      city: 'Baghdad',
      area: 'Karrada',
      street: '10',
      building: '20',
    });
  });

  it('offers each past address once, and a new one', async () => {
    await start({ history: [order(), order({ id: 'o2' })] });

    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Change address')
      ?.click();
    await render();

    const choices = element.querySelectorAll<HTMLInputElement>('.choice input');
    // Two orders to the same door are one option, plus "a new address".
    expect(choices.length).toBe(2);

    choices[1].click();
    await render();

    expect(element.querySelector('app-address-form')).not.toBeNull();
  });

  it('shows what the API refused beside the field it refused', async () => {
    await start();

    type('fullName', 'Mujtaba Ibrahim');
    type('phoneNumber', '07701234567');
    type('city', 'Baghdad');
    type('street', '10');
    type('building', '20');
    placeOrderButton()?.click();
    await render();

    checkoutRequest().flush(
      { errors: { 'ShippingAddress.PhoneNumber': ['PhoneNumber is not a real number.'] } },
      { status: 400, statusText: 'Bad Request' },
    );
    await render();

    const errorsIn = (field: string) =>
      Array.from(
        element
          .querySelector(`#address-${field}`)!
          .closest('.form__row')!
          .querySelectorAll('.form__hint--error'),
      ).map((node) => node.textContent?.trim());

    expect(errorsIn('phoneNumber')).toEqual(['PhoneNumber is not a real number.']);
    expect(errorsIn('fullName')).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('has nothing to check out from an empty cart', async () => {
    await start({ cart: cart(0) });

    expect(element.querySelector('.empty__title')?.textContent?.trim()).toBe(
      'There is nothing to check out.',
    );
    expect(placeOrderButton()).toBeUndefined();
  });
});
