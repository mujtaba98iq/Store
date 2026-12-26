import { TestBed } from '@angular/core/testing';
import { accessToken } from '@app/core/testing/access-token';
import { AuthStore } from './auth-store';

const KEY = 'STOR.session';

describe('AuthStore', () => {
  /** The store reads storage once, when it is first asked for. */
  const store = () => TestBed.inject(AuthStore);

  const session = (claims: Record<string, unknown> = {}) => ({
    accessToken: accessToken(claims),
    refreshToken: 'r1',
  });

  beforeEach(() => localStorage.clear());

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('starts signed out when nothing is stored', () => {
    expect(store().isSignedIn()).toBe(false);
    expect(store().accessToken()).toBeNull();
    expect(store().isAdmin()).toBe(false);
  });

  it('restores the stored session', () => {
    const stored = session({ role: 'Admin' });
    localStorage.setItem(KEY, JSON.stringify(stored));

    expect(store().isSignedIn()).toBe(true);
    expect(store().accessToken()).toBe(stored.accessToken);
    expect(store().refreshToken()).toBe('r1');
    expect(store().isAdmin()).toBe(true);
  });

  it.each([
    'not json',
    'null',
    '{"accessToken":"a"}',
    '{"refreshToken":"r"}',
    '{"accessToken":1,"refreshToken":"r"}',
  ])('starts signed out when storage holds %s', (raw) => {
    localStorage.setItem(KEY, raw);

    expect(store().isSignedIn()).toBe(false);
  });

  it('keeps a new session in memory and in storage', () => {
    const next = session();

    store().set(next);

    expect(store().isSignedIn()).toBe(true);
    expect(store().email()).toBe('hussen@example.test');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(next);
  });

  it.each([['Admin'], [['User', 'Admin']]])('counts the role claim %j as admin', (role) => {
    store().set(session({ role }));

    expect(store().isAdmin()).toBe(true);
  });

  it.each(['admin', 'ADMIN', 'User', 'Administrator', undefined])(
    'does not count the role claim %s as admin',
    (role) => {
      store().set(session({ role }));

      expect(store().isAdmin()).toBe(false);
    },
  );

  it('treats an unreadable token as signed in without claims', () => {
    store().set({ accessToken: 'garbage', refreshToken: 'r1' });

    expect(store().isSignedIn()).toBe(true);
    expect(store().claims()).toBeNull();
    expect(store().isAdmin()).toBe(false);
  });

  it('forgets the session everywhere on clear', () => {
    store().set(session({ role: 'Admin' }));

    store().clear();

    expect(store().isSignedIn()).toBe(false);
    expect(store().refreshToken()).toBeNull();
    expect(store().isAdmin()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('starts signed out when storage cannot be read', () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(store().isSignedIn()).toBe(false);
  });

  it('keeps the session for this tab when storage cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });

    store().set(session());

    expect(store().isSignedIn()).toBe(true);
  });

  describe('when another tab changes storage', () => {
    /** What the browser sends the other tabs after one of them writes. */
    const announce = (key: string | null = KEY) =>
      window.dispatchEvent(new StorageEvent('storage', { key }));

    const mine = session({ sub: '1' });
    const theirs = { accessToken: accessToken({ sub: '2' }), refreshToken: 'r2' };

    it('adopts the new session without writing it back', () => {
      store().set(mine);
      localStorage.setItem(KEY, JSON.stringify(theirs));
      const write = vi.spyOn(Storage.prototype, 'setItem');
      const remove = vi.spyOn(Storage.prototype, 'removeItem');

      announce();

      expect(store().accessToken()).toBe(theirs.accessToken);
      expect(store().refreshToken()).toBe('r2');
      expect(write).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
    });

    it('signs in when the other tab did', () => {
      expect(store().isSignedIn()).toBe(false);
      localStorage.setItem(KEY, JSON.stringify(theirs));

      announce();

      expect(store().isSignedIn()).toBe(true);
    });

    it('signs out when the session is removed', () => {
      store().set(mine);
      localStorage.removeItem(KEY);

      announce();

      expect(store().isSignedIn()).toBe(false);
      expect(store().accessToken()).toBeNull();
    });

    it('signs out when the whole storage is emptied', () => {
      store().set(mine);
      localStorage.clear();

      announce(null);

      expect(store().isSignedIn()).toBe(false);
    });

    it('signs out when the stored session is corrupt', () => {
      store().set(mine);
      localStorage.setItem(KEY, '{not json');

      announce();

      expect(store().isSignedIn()).toBe(false);
    });

    it('ignores changes to other keys', () => {
      store().set(mine);
      localStorage.removeItem(KEY);

      announce('STOR.cart');

      expect(store().isSignedIn()).toBe(true);
    });

    it('stops listening once destroyed', () => {
      const destroyed = store();
      destroyed.set(mine);
      TestBed.resetTestingModule();
      localStorage.removeItem(KEY);

      announce();

      expect(destroyed.isSignedIn()).toBe(true);
    });
  });
});
