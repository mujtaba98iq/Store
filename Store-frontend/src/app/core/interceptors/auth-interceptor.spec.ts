import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { accessToken } from '@app/core/testing/access-token';
import { authInterceptor } from './auth-interceptor';
import { AuthStore } from '@app/core/services/common/auth-store';

const EMAIL_CLAIM = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress';
const ID_CLAIM = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier';

/** An unsigned token - the client only ever reads the claims. */
function tokenFor(email: string, role = 'Admin'): string {
  const payload = btoa(JSON.stringify({ [EMAIL_CLAIM]: email, role, exp: 4102444800 }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${payload}.signature`;
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let store: AuthStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    store = TestBed.inject(AuthStore);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  it('sends the catalogue request unauthenticated when signed out', () => {
    http.get('/api/products').subscribe();

    const request = backend.expectOne('/api/products');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ totalCount: 0, data: [] });
  });

  it('attaches the access token when signed in', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    http.get('/api/products').subscribe();

    const request = backend.expectOne('/api/products');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${tokenFor('a@b.c')}`);
    request.flush({ totalCount: 0, data: [] });
  });

  it('never attaches a token to the auth endpoints', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    http.post('/api/auth/login', {}).subscribe();

    const request = backend.expectOne('/api/auth/login');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ accessToken: 'x', refreshToken: 'y' });
  });

  it('refreshes once on a 401 and replays the request', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });
    const refreshed = tokenFor('a@b.c');

    let result: unknown;
    http.get('/api/products').subscribe((value) => (result = value));

    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });

    const refresh = backend.expectOne('/api/auth/refresh');
    expect(refresh.request.body).toEqual({ email: 'a@b.c', refreshToken: 'r1' });
    refresh.flush({ accessToken: refreshed, refreshToken: 'r2' });

    const replay = backend.expectOne('/api/products');
    expect(replay.request.headers.get('Authorization')).toBe(`Bearer ${refreshed}`);
    replay.flush({ totalCount: 1, data: ['ok'] });

    expect(result).toEqual({ totalCount: 1, data: ['ok'] });
    expect(store.refreshToken()).toBe('r2');
  });

  it('falls back to an anonymous read when the refresh fails', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'stale' });

    let result: unknown;
    http.get('/api/products').subscribe((value) => (result = value));

    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });

    const anonymous = backend.expectOne('/api/products');
    expect(anonymous.request.headers.has('Authorization')).toBe(false);
    anonymous.flush({ totalCount: 2, data: ['a', 'b'] });

    expect(result).toEqual({ totalCount: 2, data: ['a', 'b'] });
    expect(store.isSignedIn()).toBe(false);
  });

  it('shares one refresh between two requests refused together', () => {
    const refreshed = tokenFor('a@b.c', 'User');
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    http.get('/api/products').subscribe();
    http.get('/api/categories').subscribe();
    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/categories').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/auth/refresh').flush({ accessToken: refreshed, refreshToken: 'r2' });

    for (const url of ['/api/products', '/api/categories']) {
      const replay = backend.expectOne(url);
      expect(replay.request.headers.get('Authorization')).toBe(`Bearer ${refreshed}`);
      replay.flush({});
    }
  });

  it('fails a write once and stays signed in when the refresh cannot be completed', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    let status: number | undefined;
    http.post('/api/products', {}).subscribe({ error: (e) => (status = e.status) });
    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne('/api/auth/refresh')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });

    // `backend.verify` after the test fails on any further request.
    expect(status).toBe(401);
    expect(store.refreshToken()).toBe('r1');
  });

  it('reads anonymously and stays signed in when the refresh is rate limited', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });

    http.get('/api/products').subscribe();
    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne('/api/auth/refresh')
      .flush(null, { status: 429, statusText: 'Too Many Requests' });

    const anonymous = backend.expectOne('/api/products');
    expect(anonymous.request.headers.has('Authorization')).toBe(false);
    anonymous.flush({});
    expect(store.refreshToken()).toBe('r1');
  });

  describe('when the session changes under a request', () => {
    const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

    /** A session as the API issues it: a user id, and the username as the email claim. */
    const sessionOf = (id: string, username: string, refreshToken: string, extra = {}) => ({
      accessToken: accessToken({ [ID_CLAIM]: id, [EMAIL_CLAIM]: username, ...extra }),
      refreshToken,
    });

    const mine = sessionOf('1', 'hussen', 'a1');
    const mineAgain = sessionOf('1', 'hussen', 'a2', { jti: 'again' });
    const theirs = sessionOf('2', 'sara', 'b1');

    /** Another tab writes, and its `storage` event has not arrived yet. */
    const writtenElsewhere = (value: unknown) =>
      localStorage.setItem('STOR.session', JSON.stringify(value));

    /** Another tab writes, and this one has heard of it. */
    const adopted = (value: unknown) => {
      writtenElsewhere(value);
      window.dispatchEvent(new StorageEvent('storage', { key: 'STOR.session' }));
    };

    /** Sends an order as the signed-in user and reports how it ended. */
    const order = () => {
      const outcome: { status?: number; value?: unknown } = {};
      http.post('/api/orders', {}).subscribe({
        next: (value) => (outcome.value = value),
        error: (e) => (outcome.status = e.status),
      });
      const request = backend.expectOne('/api/orders');
      expect(request.request.headers.get('Authorization')).toBe(`Bearer ${mine.accessToken}`);
      return { outcome, refuse: () => request.flush(null, UNAUTHORIZED) };
    };

    const expectReplayWith = (token: string) => {
      const replay = backend.expectOne('/api/orders');
      expect(replay.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
      replay.flush({ id: 7 });
    };

    beforeEach(() => store.set(mine));

    it('does not replay a write as the user another tab has just stored', () => {
      const sent = order();
      writtenElsewhere(theirs);

      sent.refuse();

      backend.expectNone('/api/orders');
      backend.expectNone('/api/auth/refresh');
      expect(sent.outcome.status).toBe(401);
      expect(store.refreshToken()).toBe('b1');
    });

    it('neither refreshes nor replays once another user has been adopted', () => {
      const sent = order();
      adopted(theirs);

      sent.refuse();

      backend.expectNone('/api/auth/refresh');
      backend.expectNone('/api/orders');
      expect(sent.outcome.status).toBe(401);
    });

    it('reads anonymously, not as the other user', () => {
      http.get('/api/products').subscribe();
      const request = backend.expectOne('/api/products');
      writtenElsewhere(theirs);

      request.flush(null, UNAUTHORIZED);

      const anonymous = backend.expectOne('/api/products');
      expect(anonymous.request.headers.has('Authorization')).toBe(false);
      anonymous.flush({});
    });

    it('replays when the same user signed in again in another tab', () => {
      const sent = order();
      writtenElsewhere(mineAgain);

      sent.refuse();

      backend.expectNone('/api/auth/refresh');
      expectReplayWith(mineAgain.accessToken);
      expect(sent.outcome.value).toEqual({ id: 7 });
    });

    it('replays with the token it already holds, without another refresh', () => {
      const sent = order();
      adopted(mineAgain);

      sent.refuse();

      backend.expectNone('/api/auth/refresh');
      expectReplayWith(mineAgain.accessToken);
      expect(sent.outcome.value).toEqual({ id: 7 });
    });

    it('refreshes when the token it already holds has expired too', () => {
      const sent = order();
      adopted(sessionOf('1', 'hussen', 'a2', { exp: 1 }));

      sent.refuse();

      backend.expectOne('/api/auth/refresh').flush(mineAgain);
      expectReplayWith(mineAgain.accessToken);
    });

    it('knows the user by id, so a changed username still replays', () => {
      const renamed = sessionOf('1', 'hussen.iq', 'a2');
      const sent = order();
      adopted(renamed);

      sent.refuse();

      expectReplayWith(renamed.accessToken);
    });

    it('knows the user by id, so a reused username does not replay', () => {
      const sent = order();
      adopted(sessionOf('2', 'hussen', 'b1'));

      sent.refuse();

      backend.expectNone('/api/orders');
      expect(sent.outcome.status).toBe(401);
    });
  });

  it('falls back to the username for a token without a user id', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r1' });
    let status: number | undefined;
    http.post('/api/orders', {}).subscribe({ error: (e) => (status = e.status) });
    const request = backend.expectOne('/api/orders');
    store.set({ accessToken: tokenFor('other@b.c'), refreshToken: 'b1' });

    request.flush(null, { status: 401, statusText: 'Unauthorized' });

    backend.expectNone('/api/orders');
    expect(status).toBe(401);
  });

  it('does not replay a token that names nobody under a replacement session', () => {
    store.set({ accessToken: 'garbage', refreshToken: 'r1' });
    let status: number | undefined;
    http.post('/api/orders', {}).subscribe({ error: (e) => (status = e.status) });
    const request = backend.expectOne('/api/orders');
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'r2' });

    request.flush(null, { status: 401, statusText: 'Unauthorized' });

    backend.expectNone('/api/auth/refresh');
    backend.expectNone('/api/orders');
    expect(status).toBe(401);
  });

  it('does not replay a write anonymously', () => {
    store.set({ accessToken: tokenFor('a@b.c'), refreshToken: 'stale' });

    let status: number | undefined;
    http.post('/api/products', {}).subscribe({ error: (e) => (status = e.status) });

    backend.expectOne('/api/products').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401);
  });
});
