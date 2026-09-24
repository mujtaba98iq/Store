import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  PreloadAllModules,
  provideRouter,
  withInMemoryScrolling,
  withPreloading,
} from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth-interceptor';
import { errorInterceptor } from './core/interceptors/error-interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(
      withFetch(),
      // Order matters: the reporter wraps the retrier, so a 401 that the token
      // refresh recovers from never reaches the reader as a failure.
      withInterceptors([errorInterceptor, authInterceptor]),
    ),
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      // Every route is lazy, so without this the first visit to each one waits a
      // round trip for its chunk before it can even start rendering. Preloading
      // begins only after the first route has settled, so it costs the initial
      // paint nothing and every navigation after it is served from memory.
      withPreloading(PreloadAllModules),
    ),
  ],
};
