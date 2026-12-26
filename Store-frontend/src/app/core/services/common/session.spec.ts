import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { ApiAuthService } from '@app/core/services/api/auth';
import { accessToken } from '@app/core/testing/access-token';
import { AuthStore } from './auth-store';
import { SessionService } from './session';
import { ToastService } from './toast';

const EMAIL = 'hussen@example.test';
const KEY = 'STOR.session';
const REFUSED = { status: 401, statusText: 'Unauthorized' };

describe('SessionService', () => {
  let session: SessionService;
  let store: AuthStore;
  let toasts: ToastService;
  let backend: HttpTestingController;

  const first = { accessToken: accessToken({ sub: '1' }), refreshToken: 'r1' };
  const second = { accessToken: accessToken({ sub: '2' }), refreshToken: 'r2' };
  const messages = () => toasts.toasts().map((toast) => toast.message);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    session = TestBed.inject(SessionService);
    store = TestBed.inject(AuthStore);
    toasts = TestBed.inject(ToastService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    backend.verify();
    toasts.clear();
    localStorage.clear();
  });

  it('stores what sign-in answers with and says so', () => {
    session.signIn({ username: 'hussen.iq', password: 'secret' }).subscribe();

    const request = backend.expectOne('/api/auth/login');
    expect(request.request.body).toEqual({ username: 'hussen.iq', password: 'secret' });
    request.flush(first);

    expect(store.accessToken()).toBe(first.accessToken);
    expect(store.refreshToken()).toBe('r1');
    expect(messages()).toEqual(['Signed in successfully.']);
  });

  it('stays signed out when sign-in is refused', () => {
    let failed = false;
    session
      .signIn({ username: 'hussen.iq', password: 'wrong' })
      .subscribe({ error: () => (failed = true) });

    backend.expectOne('/api/auth/login').flush(null, REFUSED);

    expect(failed).toBe(true);
    expect(store.isSignedIn()).toBe(false);
    expect(messages()).toEqual([]);
  });

  it('signs out at once and tells the API to revoke the refresh token', () => {
    store.set(first);

    session.signOut();

    expect(store.isSignedIn()).toBe(false);
    expect(messages()).toEqual(['You have been signed out.']);
    const request = backend.expectOne('/api/auth/logout');
    expect(request.request.body).toEqual({ email: EMAIL, refreshToken: 'r1' });
    request.flush(null);
  });

  it('stays signed out when the logout call fails', () => {
    store.set(first);

    session.signOut();
    backend.expectOne('/api/auth/logout').flush(null, REFUSED);

    expect(store.isSignedIn()).toBe(false);
  });

  it('signs out without a logout call when the token names nobody', () => {
    store.set({ accessToken: 'garbage', refreshToken: 'r1' });

    session.signOut();

    expect(store.isSignedIn()).toBe(false);
    backend.expectNone('/api/auth/logout');
  });

  it('refreshes once for callers that arrive together, then again later', () => {
    store.set(first);
    const answers: string[] = [];

    session.refresh().subscribe((next) => answers.push(next.refreshToken));
    session.refresh().subscribe((next) => answers.push(next.refreshToken));
    const request = backend.expectOne('/api/auth/refresh');
    expect(request.request.body).toEqual({ email: EMAIL, refreshToken: 'r1' });
    request.flush(second);

    expect(answers).toEqual(['r2', 'r2']);
    expect(store.accessToken()).toBe(second.accessToken);

    session.refresh().subscribe();
    backend.expectOne('/api/auth/refresh').flush(first);
  });

  it('ends the session when the refresh is refused', () => {
    store.set(first);
    let failed = false;

    session.refresh().subscribe({ error: () => (failed = true) });
    backend.expectOne('/api/auth/refresh').flush(null, REFUSED);

    expect(failed).toBe(true);
    expect(store.isSignedIn()).toBe(false);
  });

  it('fails without a request when there is nothing to refresh with', () => {
    let failed = false;

    session.refresh().subscribe({ error: () => (failed = true) });

    expect(failed).toBe(true);
    backend.expectNone('/api/auth/refresh');
  });

  it.each([
    [0, ''],
    [429, 'Too Many Requests'],
    [500, 'Internal Server Error'],
    [503, 'Service Unavailable'],
  ])('keeps the session when the refresh fails with status %i', (status, statusText) => {
    store.set(first);
    let received: unknown;

    session.refresh().subscribe({ error: (error) => (received = error.status) });
    const request = backend.expectOne('/api/auth/refresh');
    if (status === 0) {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush(null, { status, statusText });
    }

    expect(received).toBe(status);
    expect(store.refreshToken()).toBe('r1');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(first);
  });

  it.each([
    [400, 'Bad Request'],
    [401, 'Unauthorized'],
  ])('ends the session when the refresh is rejected with status %i', (status, statusText) => {
    store.set(first);
    let received: unknown;

    session.refresh().subscribe({ error: (error) => (received = error.status) });
    backend.expectOne('/api/auth/refresh').flush(null, { status, statusText });

    expect(received).toBe(status);
    expect(store.isSignedIn()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  /** Writes as another tab would, before its `storage` event has arrived here. */
  const writtenElsewhere = (value: unknown) => localStorage.setItem(KEY, JSON.stringify(value));

  it('adopts a session another tab stored instead of sending its own token', () => {
    store.set(first);
    writtenElsewhere(second);
    let answer: unknown;

    session.refresh().subscribe((next) => (answer = next));

    backend.expectNone('/api/auth/refresh');
    expect(answer).toEqual(second);
    expect(store.accessToken()).toBe(second.accessToken);
  });

  it('refreshes with the newer token when the stored access token has expired', () => {
    store.set(first);
    writtenElsewhere({ accessToken: accessToken({ exp: 1 }), refreshToken: 'r2' });

    session.refresh().subscribe();

    const request = backend.expectOne('/api/auth/refresh');
    expect(request.request.body).toEqual({ email: EMAIL, refreshToken: 'r2' });
    request.flush(first);
  });

  it.each([
    [20, 1],
    [60, 0],
  ])('treats a stored token %i s from expiry with %i refresh calls', (seconds, calls) => {
    store.set(first);
    const exp = Math.floor(Date.now() / 1000) + seconds;
    writtenElsewhere({ accessToken: accessToken({ exp }), refreshToken: 'r2' });

    session.refresh().subscribe();

    const requests = backend.match('/api/auth/refresh');
    expect(requests.length).toBe(calls);
    requests.forEach((request) => request.flush(second));
  });

  it('adopts a stored token that states no expiry', () => {
    store.set(first);
    const lasting = { accessToken: accessToken({ exp: undefined }), refreshToken: 'r2' };
    writtenElsewhere(lasting);
    let answer: unknown;

    session.refresh().subscribe((next) => (answer = next));

    backend.expectNone('/api/auth/refresh');
    expect(answer).toEqual(lasting);
  });

  it('sends nothing when another tab has signed out', () => {
    store.set(first);
    localStorage.removeItem(KEY);
    let failed = false;

    session.refresh().subscribe({ error: () => (failed = true) });

    backend.expectNone('/api/auth/refresh');
    expect(failed).toBe(true);
    expect(store.isSignedIn()).toBe(false);
  });

  it('keeps the session another tab stored when its own token is rejected', () => {
    store.set(first);
    let answer: unknown;

    session.refresh().subscribe((next) => (answer = next));
    writtenElsewhere(second);
    backend.expectOne('/api/auth/refresh').flush(null, REFUSED);

    expect(answer).toEqual(second);
    expect(store.refreshToken()).toBe('r2');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(second);
  });

  it('does not sign back in when another tab signed out during the refresh', () => {
    store.set(first);
    let failed = false;

    session.refresh().subscribe({ error: () => (failed = true) });
    localStorage.removeItem(KEY);
    backend.expectOne('/api/auth/refresh').flush(second);

    expect(failed).toBe(true);
    expect(store.isSignedIn()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('does not overwrite a session stored by another tab during the refresh', () => {
    const theirs = { accessToken: accessToken({ sub: '3' }), refreshToken: 'r3' };
    store.set(first);
    let answer: unknown;

    session.refresh().subscribe((next) => (answer = next));
    writtenElsewhere(theirs);
    backend.expectOne('/api/auth/refresh').flush(second);

    expect(answer).toEqual(theirs);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(theirs);
  });

  it('sends its own token when storage is older because it could not be written', () => {
    store.set(first);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.set(second);

    session.refresh().subscribe();

    const request = backend.expectOne('/api/auth/refresh');
    expect(request.request.body).toEqual({ email: EMAIL, refreshToken: 'r2' });
    request.flush(first);
  });

  describe('in two tabs', () => {
    /** A tab of its own: its own memory, the same storage and backend. */
    const openTab = () => {
      const tab = createEnvironmentInjector(
        [AuthStore, ApiAuthService, ToastService, SessionService],
        TestBed.inject(EnvironmentInjector),
      );
      return { session: tab.get(SessionService), store: tab.get(AuthStore) };
    };

    /** Lets queued lock callbacks and their results run. */
    const settle = () => new Promise((resolve) => setTimeout(resolve));

    /** One queue per name, which is what `navigator.locks` gives exclusive locks. */
    const fakeLocks = () => {
      const tails = new Map<string, Promise<unknown>>();
      return {
        request: vi.fn((name: string, work: () => Promise<unknown>) => {
          const result = (tails.get(name) ?? Promise.resolve()).then(work);
          tails.set(
            name,
            result.catch(() => undefined),
          );
          return result;
        }),
      };
    };

    const shareLocks = () => {
      const locks = fakeLocks();
      Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
      return locks;
    };

    afterEach(() => Reflect.deleteProperty(navigator, 'locks'));

    it('makes one call for both, and the second tab adopts the result', async () => {
      const locks = shareLocks();
      writtenElsewhere(first);
      const one = openTab();
      const two = openTab();
      const answers: unknown[] = [];

      one.session.refresh().subscribe((next) => answers.push(next));
      two.session.refresh().subscribe((next) => answers.push(next));
      await settle();

      const request = backend.expectOne('/api/auth/refresh');
      expect(request.request.body).toEqual({ email: EMAIL, refreshToken: 'r1' });
      request.flush(second);
      await settle();

      // No storage event was sent: the second tab found the result by reading.
      backend.expectNone('/api/auth/refresh');
      expect(answers).toEqual([second, second]);
      expect(two.store.refreshToken()).toBe('r2');
      expect(locks.request.mock.calls.map(([name]) => name)).toEqual([
        'stor-refresh',
        'stor-refresh',
      ]);
    });

    it('adopts the result even when the storage event arrives while it waits', async () => {
      shareLocks();
      writtenElsewhere(first);
      const one = openTab();
      const two = openTab();
      let answer: unknown;

      one.session.refresh().subscribe();
      two.session.refresh().subscribe((next) => (answer = next));
      await settle();
      backend.expectOne('/api/auth/refresh').flush(second);
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
      await settle();

      backend.expectNone('/api/auth/refresh');
      expect(answer).toEqual(second);
    });

    it('releases the lock after a failure, so the next tab can try', async () => {
      shareLocks();
      writtenElsewhere(first);
      const one = openTab();
      const two = openTab();
      const failures: unknown[] = [];

      one.session.refresh().subscribe({ error: (error) => failures.push(error.status) });
      two.session.refresh().subscribe();
      await settle();
      backend
        .expectOne('/api/auth/refresh')
        .flush(null, { status: 500, statusText: 'Internal Server Error' });
      await settle();

      const retry = backend.expectOne('/api/auth/refresh');
      expect(retry.request.body).toEqual({ email: EMAIL, refreshToken: 'r1' });
      retry.flush(second);
      await settle();

      expect(failures).toEqual([500]);
      expect(two.store.refreshToken()).toBe('r2');
    });

    it('gives up on an unanswered refresh and lets the next tab try', async () => {
      vi.useFakeTimers();
      shareLocks();
      writtenElsewhere(first);
      const one = openTab();
      const two = openTab();
      let failure: unknown;

      one.session.refresh().subscribe({ error: (error) => (failure = error.name) });
      two.session.refresh().subscribe();
      await vi.advanceTimersByTimeAsync(0);
      const hung = backend.expectOne('/api/auth/refresh');

      await vi.advanceTimersByTimeAsync(59_999);
      expect(failure).toBeUndefined();
      backend.expectNone('/api/auth/refresh');
      await vi.advanceTimersByTimeAsync(1);

      expect(failure).toBe('TimeoutError');
      expect(hung.cancelled).toBe(true);
      expect(one.store.refreshToken()).toBe('r1');
      const retry = backend.expectOne('/api/auth/refresh');
      expect(retry.request.body).toEqual({ email: EMAIL, refreshToken: 'r1' });
      retry.flush(second);
      await vi.advanceTimersByTimeAsync(0);
      expect(two.store.refreshToken()).toBe('r2');
    });

    it('calls at once from each tab when there are no Web Locks', () => {
      expect(navigator.locks).toBeUndefined();
      writtenElsewhere(first);
      const one = openTab();
      const two = openTab();
      const answers: unknown[] = [];

      one.session.refresh().subscribe((next) => answers.push(next));
      two.session.refresh().subscribe((next) => answers.push(next));

      const [winner, loser] = backend.match('/api/auth/refresh');
      winner.flush(second);
      loser.flush(null, REFUSED);

      expect(answers).toEqual([second, second]);
      expect(two.store.isSignedIn()).toBe(true);
    });
  });
});
