import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { firstValueFrom } from 'rxjs';

import { APP_CONFIG } from '../config/app-config.token';
import { AuthService } from '../services/auth/auth.service';

export const authInterceptorInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const appConfig = inject(APP_CONFIG);

  const accessToken = authService.getAccessToken();
  const requestWithToken = accessToken
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${accessToken}`,
        },
      })
    : req;

  const isRefreshCall = /refresh/i.test(req.url);
  const isTokenEndpoint = req.url === appConfig.auth.tokenUrl;

  return next(requestWithToken).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        isRefreshCall ||
        isTokenEndpoint
      ) {
        return throwError(() => error);
      }

      return from(firstValueFrom(authService.refreshToken())).pipe(
        catchError((refreshError: unknown) => {
          authService.clearSession();
          void router.navigate(['/login']);
          return throwError(() => refreshError);
        }),
        switchMap((tokenResponse) => {
          const newToken = tokenResponse?.accessToken;

          if (!newToken) {
            authService.clearSession();
            void router.navigate(['/login']);
            return throwError(() => error);
          }

          authService.storeAccessToken(newToken);

          const retryRequest = req.clone({
            setHeaders: {
              Authorization: `Bearer ${newToken}`,
            },
          });

          return next(retryRequest).pipe(
            catchError((retryError: unknown) => {
              if (
                retryError instanceof HttpErrorResponse &&
                retryError.status === 401
              ) {
                authService.clearSession();
                void router.navigate(['/login']);
              }
              return throwError(() => retryError);
            }),
          );
        }),
      );
    }),
  );
};
