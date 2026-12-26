import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Header } from '@app/core/layout/header/header';
import { AuthStore } from '@app/core/services/common/auth-store';
import { routes } from '../../app.routes';
import { tokenFor } from '../orders/testing/order-fixtures';

describe('Admin orders access', () => {
  const signInAs = (role: string) =>
    TestBed.inject(AuthStore).set({ accessToken: tokenFor('a@b.c', role), refreshToken: 'r1' });

  const adminLink = async () => {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector('a[href="/admin/orders"]');
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => localStorage.clear());

  it('lets an admin open /admin/orders', async () => {
    signInAs('Admin');
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin/orders');

    expect(router.url).toBe('/admin/orders');
  });

  it('sends a signed-in shopper to sign in instead', async () => {
    signInAs('User');
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin/orders');

    expect(router.url).toBe('/login?returnUrl=%2Fadmin%2Forders');
  });

  it('shows the header link to an admin', async () => {
    signInAs('Admin');

    expect((await adminLink())?.textContent?.trim()).toBe('Manage orders');
  });

  it.each(['User', null])('hides the header link from role %s', async (role) => {
    if (role) {
      signInAs(role);
    }

    expect(await adminLink()).toBeNull();
  });
});
