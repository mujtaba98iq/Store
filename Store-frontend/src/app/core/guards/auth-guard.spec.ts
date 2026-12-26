import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthStore } from '@app/core/services/common/auth-store';
import { accessToken } from '@app/core/testing/access-token';
import { routes } from '../../app.routes';

/** Every route that needs an account but no particular role. */
const PAGES = ['/cart', '/checkout', '/orders', '/orders/o1'];

/**
 * Driven through the real route table, so a route that loses its guard fails too.
 * The guard only decides what the client shows; the API is what protects the data.
 */
describe('authGuard', () => {
  let router: Router;

  const signIn = (claims: Record<string, unknown> = {}) =>
    TestBed.inject(AuthStore).set({ accessToken: accessToken(claims), refreshToken: 'r1' });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => localStorage.clear());

  it.each(PAGES)('sends a signed-out visitor from %s to sign in and back', async (url) => {
    await router.navigateByUrl(url);

    expect(router.url).toBe(`/login?returnUrl=${encodeURIComponent(url)}`);
  });

  it.each(PAGES)('lets a signed-in shopper open %s', async (url) => {
    signIn({ role: 'User' });

    await router.navigateByUrl(url);

    expect(router.url).toBe(url);
  });

  // Expiry is not the guard's business: the interceptor finds out on the next
  // call, refreshes, and only a refused refresh ends the session.
  it('lets an expired access token through without trying to refresh it', async () => {
    signIn({ role: 'User', exp: 1 });

    await router.navigateByUrl('/cart');

    expect(router.url).toBe('/cart');
    TestBed.inject(HttpTestingController).verify();
  });
});
