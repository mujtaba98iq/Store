import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  defer,
  finalize,
  firstValueFrom,
  map,
  of,
  shareReplay,
  tap,
  throwError,
  timeout,
} from 'rxjs';
import { AuthSession, Credentials } from '@app/core/models/interfaces/auth-session';
import { ApiAuthService } from '@app/core/services/api/auth';
import { readAccessToken } from '@app/core/utils/jwt';
import { AuthStore } from './auth-store';
import { ToastService } from './toast';

/** Held while one tab refreshes, so that the others wait and then take its result. */
const REFRESH_LOCK = 'stor-refresh';

/**
 * How long an unanswered refresh may keep the lock from the other tabs. As long as
 * the proxy waits for the API (nginx `proxy_read_timeout`): giving up sooner would
 * throw away a rotation the server goes on to make, and with it the session.
 */
const REFRESH_TIMEOUT_MS = 60_000;

/** A token this close to expiry is not worth taking over: it, or our clock, may be off. */
const CLOCK_SKEW_MS = 30_000;

/** Whether an access token is still worth sending. One that states no expiry is. */
export function isUnexpired(accessToken: string): boolean {
  const expiresAt = readAccessToken(accessToken)?.expiresAt ?? null;
  return expiresAt === null || expiresAt - CLOCK_SKEW_MS > Date.now();
}

/** Sign-in, sign-out, and an access-token refresh that runs once across all tabs. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(ApiAuthService);
  private readonly store = inject(AuthStore);
  private readonly toasts = inject(ToastService);

  /** Shared while a refresh is in flight so parallel 401s trigger only one call. */
  private inFlight: Observable<AuthSession> | null = null;

  signIn(credentials: Credentials): Observable<AuthSession> {
    return this.api.login(credentials).pipe(
      tap((session) => {
        this.store.set(session);
        // Announced here rather than on the sign-in page: the page navigates away
        // the moment this resolves, and the toast outlives the navigation.
        this.toasts.success('Signed in successfully.');
      }),
    );
  }

  signOut(): void {
    const email = this.store.email();
    const refreshToken = this.store.refreshToken();
    this.store.clear();
    this.toasts.info('You have been signed out.');

    if (email && refreshToken) {
      // Best effort - the client is signed out either way.
      this.api.logout(email, refreshToken).subscribe({ error: () => undefined });
    }
  }

  refresh(): Observable<AuthSession> {
    if (this.inFlight) {
      return this.inFlight;
    }

    // What this tab holds as it asks. Storage holding something else by the time
    // the call is due means another tab got there first.
    const held = this.store.refreshToken();
    if (!this.store.email() || !held) {
      return throwError(() => new Error('No refresh token available.'));
    }

    this.inFlight = this.acrossTabs(this.renew(held)).pipe(
      finalize(() => {
        this.inFlight = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.inFlight;
  }

  private acrossTabs(work: Observable<AuthSession>): Observable<AuthSession> {
    // Missing outside secure contexts and in old browsers: single-flight per tab then.
    const locks: LockManager | undefined = navigator.locks;
    return locks
      ? defer(async () => await locks.request(REFRESH_LOCK, () => firstValueFrom(work)))
      : work;
  }

  /** Decides from storage, at the moment of the call, whether there is one to make. */
  private renew(held: string): Observable<AuthSession> {
    return defer(() => {
      this.store.sync();
      const stored = this.current();
      const email = this.store.email();
      if (!stored || !email) {
        return throwError(() => new Error('Signed out in another tab.'));
      }

      if (stored.refreshToken !== held && isUnexpired(stored.accessToken)) {
        return of(stored);
      }

      return this.api.refresh(email, stored.refreshToken).pipe(
        timeout({ first: REFRESH_TIMEOUT_MS }),
        map((session) => this.accept(stored.refreshToken, session)),
        catchError((error: unknown) => this.refused(stored.refreshToken, error)),
      );
    });
  }

  /** Keeps the answer, unless the session it renews was ended or replaced meanwhile. */
  private accept(sent: string, answer: AuthSession): AuthSession {
    this.store.sync();
    const stored = this.current();
    if (!stored) {
      throw new Error('Signed out while refreshing.');
    }

    if (stored.refreshToken !== sent) {
      return stored;
    }

    this.store.set(answer);
    return answer;
  }

  /**
   * Only a rejected token ends the session. A dead connection, a rate limit or a
   * server fault says nothing about it, so it is kept for a later attempt.
   */
  private refused(sent: string, error: unknown): Observable<AuthSession> {
    if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 401)) {
      this.store.sync();
      const stored = this.current();
      // Rejected because another tab had already rotated it: take that one.
      if (stored && stored.refreshToken !== sent) {
        return of(stored);
      }
      this.store.clear();
    }

    return throwError(() => error);
  }

  private current(): AuthSession | null {
    const accessToken = this.store.accessToken();
    const refreshToken = this.store.refreshToken();
    return accessToken && refreshToken ? { accessToken, refreshToken } : null;
  }
}
