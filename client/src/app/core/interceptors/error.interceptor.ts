import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

const AUTH_ACTION_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/verify-otp',
  '/auth/resend-otp',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/password',
];

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((err: unknown) => {
      const isAuthAction = AUTH_ACTION_ENDPOINTS.some((path) => req.url.includes(path));
      if (err instanceof HttpErrorResponse && err.status === 401 && !isAuthAction) {
        auth.logout();
      }
      return throwError(() => err);
    })
  );
};
