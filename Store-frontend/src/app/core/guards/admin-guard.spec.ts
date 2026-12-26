import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from '@app/core/interceptors/auth-interceptor';
import { AuthStore } from '@app/core/services/common/auth-store';
import { accessToken } from '@app/core/testing/access-token';
import { routes } from '../../app.routes';

const PAGES = ['/categories', '/users', '/product-variants', '/inventories', '/admin/orders'];

/**
 * Driven through the real route table, so a route that loses its guard fails too.
 * The guard is a UX gate: it reads an unverified claim, and the API's role check
 * is what actually protects the data.
 */
describe('adminGuard', () => {
  let router: Router;

  const signIn = (claims: Record<string, unknown>) =>
    TestBed.inject(AuthStore).set({ accessToken: accessToken(claims), refreshToken: 'r1' });

  const loginFor = (url: string) => `/login?returnUrl=${encodeURIComponent(url)}`;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => localStorage.clear());

  it.each(PAGES)('sends a signed-out visitor from %s to sign in and back', async (url) => {
    await router.navigateByUrl(url);

    expect(router.url).toBe(loginFor(url));
  });

  it.each(PAGES)('sends a signed-in shopper away from %s to sign in', async (url) => {
    signIn({ role: 'User' });

    await router.navigateByUrl(url);

    expect(router.url).toBe(loginFor(url));
  });

  it.each(PAGES)('lets an admin open %s', async (url) => {
    signIn({ role: 'Admin' });

    await router.navigateByUrl(url);

    expect(router.url).toBe(url);
  });

  // The guard reads the claim and ignores `exp`, and does not refresh.
  it('lets an expired admin token through without trying to refresh it', async () => {
    signIn({ role: 'Admin', exp: 1 });

    await router.navigateByUrl('/users');

    expect(router.url).toBe('/users');
    TestBed.inject(HttpTestingController).verify();
  });

  it('redirects once an API call has failed to refresh the expired session', async () => {
    signIn({ role: 'Admin', exp: 1 });
    const backend = TestBed.inject(HttpTestingController);
    const refused = { status: 401, statusText: 'Unauthorized' };

    TestBed.inject(HttpClient)
      .post('/api/users', {})
      .subscribe({ error: () => undefined });
    backend.expectOne('/api/users').flush(null, refused);
    backend.expectOne('/api/auth/refresh').flush(null, refused);
    await router.navigateByUrl('/users');

    expect(router.url).toBe(loginFor('/users'));
  });
});
