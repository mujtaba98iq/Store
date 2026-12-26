import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { AccessTokenClaims, AuthSession } from '@app/core/models/interfaces/auth-session';
import { readAccessToken } from '@app/core/utils/jwt';

const STORAGE_KEY = 'STOR.session';

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const { accessToken, refreshToken } = parsed as Partial<AuthSession>;
    return typeof accessToken === 'string' && typeof refreshToken === 'string'
      ? { accessToken, refreshToken }
      : null;
  } catch {
    // Private browsing or blocked storage - start signed out.
    return null;
  }
}

/**
 * Holds the signed-in session as signals and mirrors it to `localStorage`, which
 * every tab shares: what another tab writes there is adopted here.
 * Root-scoped: the header, the interceptor and the catalogue all read it.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly session = signal<AuthSession | null>(readStoredSession());

  /** Set when the last write failed, which leaves storage older than this tab. */
  private unsaved = false;

  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly refreshToken = computed(() => this.session()?.refreshToken ?? null);

  readonly claims = computed<AccessTokenClaims | null>(() => {
    const token = this.accessToken();
    return token ? readAccessToken(token) : null;
  });

  readonly isSignedIn = computed(() => this.session() !== null);
  readonly email = computed(() => this.claims()?.email ?? null);
  readonly isAdmin = computed(() => this.claims()?.roles.includes('Admin') ?? false);

  constructor() {
    // Fires only for writes made by other tabs. A `null` key means one of them
    // emptied the whole storage, the session with it.
    const onStorage = (event: StorageEvent): void => {
      if (event.key === STORAGE_KEY || event.key === null) {
        this.unsaved = false;
        this.sync();
      }
    };

    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  /**
   * Takes over what storage holds now, without writing it back. For callers that
   * cannot wait for the `storage` event to arrive.
   */
  sync(): void {
    if (!this.unsaved) {
      this.session.set(readStoredSession());
    }
  }

  set(session: AuthSession): void {
    this.session.set(session);
    this.persist(session);
  }

  clear(): void {
    this.session.set(null);
    this.persist(null);
  }

  private persist(session: AuthSession | null): void {
    try {
      if (session) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
      this.unsaved = false;
    } catch {
      // Storage is unavailable; the session still lives for this tab.
      this.unsaved = true;
    }
  }
}
