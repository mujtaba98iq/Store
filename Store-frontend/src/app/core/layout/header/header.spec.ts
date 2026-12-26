import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthStore } from '@app/core/services/common/auth-store';
import { accessToken } from '@app/core/testing/access-token';
import { Header } from './header';

describe('Header', () => {
  let fixture: ComponentFixture<Header>;
  let element: HTMLElement;

  const signIn = () =>
    TestBed.inject(AuthStore).set({
      accessToken: accessToken({ role: 'User' }),
      refreshToken: 'r1',
    });

  const ordersLink = () => element.querySelector('nav a[href="/orders"]');

  const render = () => {
    fixture = TestBed.createComponent(Header);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => localStorage.clear());

  it('does not show a signed-out visitor the Orders link', () => {
    render();

    expect(element.querySelector('nav a[href="/products"]')).not.toBeNull();
    expect(ordersLink()).toBeNull();
    expect(element.querySelector('a[aria-label="Sign in"]')).not.toBeNull();
  });

  it('shows a signed-in shopper the Orders link', () => {
    signIn();
    render();

    expect(ordersLink()?.textContent?.trim()).toBe('Orders');
  });

  it('signs out from its button, drops the Orders link and goes home', () => {
    signIn();
    render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    element.querySelector<HTMLButtonElement>('button[aria-label^="Sign out"]')!.click();
    fixture.detectChanges();

    expect(TestBed.inject(AuthStore).isSignedIn()).toBe(false);
    expect(ordersLink()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/']);
  });
});
