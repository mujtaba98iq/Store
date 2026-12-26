import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AUTH_BASE_URL } from '@app/core/services/api/auth';
import { AuthStore } from '@app/core/services/common/auth-store';
import { SessionService, isUnexpired } from '@app/core/services/common/session';
import { readAccessToken } from '@app/core/utils/jwt';

function withBearer<T>(request: HttpRequest<T>, token: string): HttpRequest<T> {
  return request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

/**
 * Whom a token speaks for: the user id, or failing that the username, which the
 * API issues under the email claim. `null` when the token says neither, and such a
 * request is never replayed with a token: nothing shows whose it would be.
 */
function identityOf(token: string): string | null {
  const claims = readAccessToken(token);
  if (claims?.userId) {
    return `id:${claims.userId}`;
  }
  return claims?.email ? `name:${claims.email}` : null;
}

/**
 * Attaches the access token and, on a 401, refreshes it once and replays the
 * request. A request is only ever replayed for the user who sent it: the session
 * is shared by every tab, and another of them may have signed in as someone else.
 * If there is no replay, a read is repeated anonymously - the catalogue is
 * public, so a dead session should not hide it. Calls to the auth endpoints are
 * left alone.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.url.startsWith(AUTH_BASE_URL)) {
    return next(request);
  }

  const store = inject(AuthStore);
  const session = inject(SessionService);

  const token = store.accessToken();
  if (!token) {
    return next(request);
  }

  return next(withBearer(request, token)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }

      const retryAnonymously = () =>
        request.method === 'GET' ? next(request) : throwError(() => error);

      if (!store.refreshToken()) {
        return retryAnonymously();
      }

      const sender = identityOf(token);
      const isSender = (other: string) => sender !== null && identityOf(other) === sender;

      // Another account has taken over since: its session is not ours to renew.
      const current = store.accessToken();
      if (current && !isSender(current)) {
        return retryAnonymously();
      }

      // Already renewed for this user, here or in another tab.
      if (current && current !== token && isUnexpired(current)) {
        return next(withBearer(request, current)).pipe(catchError(() => retryAnonymously()));
      }

      return session.refresh().pipe(
        switchMap((refreshed) =>
          isSender(refreshed.accessToken)
            ? next(withBearer(request, refreshed.accessToken))
            : throwError(() => error),
        ),
        catchError(() => retryAnonymously()),
      );
    }),
  );
};
