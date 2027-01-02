import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ApiEnvelope,
  AuthResponseData,
  AvatarCode,
  OperatorProfile,
  OtpChallengeResponse,
} from '../models/auth.model';
import { BackendConfigService } from './backend-config.service';

const TOKEN_STORAGE_KEY = 'cybershield_soc_token';
const USER_STORAGE_KEY = 'cybershield_soc_user';

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly backend = inject(BackendConfigService);

  private readonly tokenSignal = signal<string | null>(this.readStoredToken());
  private readonly userSignal = signal<OperatorProfile | null>(this.readStoredUser());
  private readonly pendingChallengeSignal = signal<OtpChallengeResponse | null>(null);
  private readonly noticeSignal = signal<string | null>(null);
  private readonly loadingSignal = signal<boolean>(false);
  private readonly errorSignal = signal<string | null>(null);

  readonly token = this.tokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly pendingChallenge = this.pendingChallengeSignal.asReadonly();
  readonly notice = this.noticeSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal() && this.userSignal()));

  clearError(): void {
    this.errorSignal.set(null);
  }

  clearMessages(): void {
    this.errorSignal.set(null);
    this.noticeSignal.set(null);
  }

  clearPendingChallenge(): void {
    this.pendingChallengeSignal.set(null);
    this.clearMessages();
  }

  async register(payload: {
    username: string;
    email: string;
    password: string;
    callsign?: string;
    avatarCode?: AvatarCode;
  }): Promise<boolean> {
    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<OtpChallengeResponse>>(
          `${this.backend.apiBaseUrl()}/auth/register`,
          payload
        )
      );
      this.pendingChallengeSignal.set(response.data);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Registration failed'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async login(payload: { identifier: string; password: string }): Promise<boolean> {
    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<OtpChallengeResponse>>(
          `${this.backend.apiBaseUrl()}/auth/login`,
          payload
        )
      );
      this.pendingChallengeSignal.set(response.data);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Invalid operator credentials'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async demoLogin(): Promise<boolean> {
    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<AuthResponseData>>(
          `${this.backend.apiBaseUrl()}/auth/demo-login`,
          {}
        )
      );
      this.pendingChallengeSignal.set(null);
      this.persistSession(response.data.token, response.data.user);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Demo login unavailable'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async verifyOtp(otp: string): Promise<boolean> {
    const challenge = this.pendingChallengeSignal();
    if (!challenge) {
      this.errorSignal.set('OTP session expired. Request a new code.');
      return false;
    }

    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<AuthResponseData>>(
          `${this.backend.apiBaseUrl()}/auth/verify-otp`,
          { challengeId: challenge.challengeId, otp: otp.trim() }
        )
      );
      this.pendingChallengeSignal.set(null);
      this.persistSession(response.data.token, response.data.user);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Invalid verification code'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async resendOtp(): Promise<boolean> {
    const challenge = this.pendingChallengeSignal();
    if (!challenge) {
      return false;
    }

    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<OtpChallengeResponse>>(
          `${this.backend.apiBaseUrl()}/auth/resend-otp`,
          { challengeId: challenge.challengeId }
        )
      );
      this.pendingChallengeSignal.set(response.data);
      this.noticeSignal.set(`New verification code sent to ${response.data.emailMasked}`);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Unable to resend OTP right now'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async requestPasswordReset(identifier: string): Promise<boolean> {
    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<OtpChallengeResponse>>(
          `${this.backend.apiBaseUrl()}/auth/forgot-password`,
          { identifier }
        )
      );
      this.pendingChallengeSignal.set(response.data);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Unable to send password reset code'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async resetPasswordWithOtp(otp: string, newPassword: string): Promise<boolean> {
    const challenge = this.pendingChallengeSignal();
    if (!challenge) {
      this.errorSignal.set('Reset session expired. Request a new code.');
      return false;
    }

    this.loadingSignal.set(true);
    this.clearMessages();

    try {
      const response = await firstValueFrom(
        this.http.post<ApiEnvelope<{ message: string }>>(
          `${this.backend.apiBaseUrl()}/auth/reset-password`,
          { challengeId: challenge.challengeId, otp: otp.trim(), newPassword }
        )
      );
      this.pendingChallengeSignal.set(null);
      this.noticeSignal.set(response.data.message);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Password reset failed'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async refreshProfile(): Promise<OperatorProfile | null> {
    if (!this.tokenSignal()) {
      return null;
    }

    try {
      const response = await firstValueFrom(
        this.http.get<ApiEnvelope<{ user: OperatorProfile }>>(
          `${this.backend.apiBaseUrl()}/auth/me`
        )
      );
      this.updateStoredUser(response.data.user);
      return response.data.user;
    } catch {
      return this.userSignal();
    }
  }

  async updateProfile(payload: { callsign?: string; avatarCode?: AvatarCode }): Promise<boolean> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    try {
      const response = await firstValueFrom(
        this.http.patch<ApiEnvelope<{ user: OperatorProfile }>>(
          `${this.backend.apiBaseUrl()}/auth/profile`,
          payload
        )
      );
      this.updateStoredUser(response.data.user);
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Profile update failed'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<boolean> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    try {
      await firstValueFrom(
        this.http.patch<ApiEnvelope<{ message: string }>>(
          `${this.backend.apiBaseUrl()}/auth/password`,
          payload
        )
      );
      return true;
    } catch (err) {
      this.errorSignal.set(this.extractErrorMessage(err, 'Password update failed'));
      return false;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  logout(): void {
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    this.errorSignal.set(null);
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
    }
    void this.router.navigate(['/']);
  }

  private persistSession(token: string, user: OperatorProfile): void {
    this.tokenSignal.set(token);
    this.userSignal.set(user);
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } catch {
    }
  }

  private updateStoredUser(user: OperatorProfile): void {
    this.userSignal.set(user);
    try {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } catch {
    }
  }

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private readStoredUser(): OperatorProfile | null {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OperatorProfile) : null;
    } catch {
      return null;
    }
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const apiErr = err.error as { error?: { message?: string } } | null;
      return apiErr?.error?.message || fallback;
    }
    return fallback;
  }
}
