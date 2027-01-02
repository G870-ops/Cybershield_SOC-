import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AvatarCode } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';
import { BackendConfigService } from '../../core/services/backend-config.service';
import { GameStateService } from '../../core/services/game-state.service';
import { Tilt3dDirective } from '../../shared/directives/tilt-3d.directive';

@Component({
  selector: 'app-landing',
  imports: [ReactiveFormsModule, RouterLink, Tilt3dDirective],
  template: `
    <div class="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
      <div class="grid gap-6 sm:gap-10 lg:grid-cols-12 lg:items-start">
        <section class="min-w-0 space-y-6 lg:col-span-7">
          <div class="space-y-4">
            <h1 class="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Practical <span class="glow-text-sky text-sky-400">incident response</span> for SOC analysts.
            </h1>

            <p class="max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Inspect realistic SIEM, firewall, authentication, and mail relay logs under live SLA timers, isolate compromised infrastructure, and review concrete remediation playbooks.
            </p>
          </div>

          <div appTilt3d [tiltIntensity]="4" class="panel panel-3d overflow-hidden rounded-lg">
            <div class="flex items-center justify-between border-b border-slate-800 bg-[#121927] px-3.5 py-2 text-xs">
              <div class="flex items-center gap-2">
                <span class="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">HIGH</span>
                <span class="font-mono text-slate-300">CORE-DB</span>
                <span class="text-slate-500">Time-based blind SQLi probe</span>
              </div>
              <span class="font-mono text-[11px] text-slate-500">Wave 2 / 6</span>
            </div>
            <div class="log-viewer border-0 px-3.5 py-3 font-mono text-xs leading-relaxed text-slate-300">
              <div><span class="mr-3 select-none text-slate-600">1</span>2026-12-03T10:18:37Z CORE-DB [SLOW-QUERY] duration=5012ms</div>
              <div><span class="mr-3 select-none text-slate-600">2</span>GET /api/orders?sort=created_at,(CASE WHEN ... THEN pg_sleep(5) END)</div>
              <div><span class="mr-3 select-none text-slate-600">3</span>Pattern: 42 requests spaced 5.0s apart from 198.51.100.12</div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0c111c] px-3.5 py-2 text-xs text-slate-400">
              <span>Coverage: Phishing, SQLi, XSS, DDoS, Brute Force</span>
              <a routerLink="/cheatsheets" class="font-medium text-sky-400 hover:text-sky-300">
                Read Field Manual &rarr;
              </a>
            </div>
          </div>

          <div appTilt3d [tiltIntensity]="4" class="panel panel-3d overflow-hidden rounded-lg">
            <div class="overflow-x-auto">
              <table class="min-w-[460px] w-full text-left text-xs">
              <thead class="border-b border-slate-800 bg-[#121927] text-slate-400">
                <tr>
                  <th class="px-3.5 py-2.5 font-medium">Mode</th>
                  <th class="px-3.5 py-2.5 font-medium">Pacing</th>
                  <th class="px-3.5 py-2.5 font-medium">XP Multiplier</th>
                  <th class="px-3.5 py-2.5 font-medium">Best For</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/80 text-slate-300">
                <tr>
                  <td class="px-3.5 py-2.5 font-semibold text-white">Solo Ops</td>
                  <td class="px-3.5 py-2.5 font-mono text-slate-400">22s–35s SLA</td>
                  <td class="px-3.5 py-2.5 font-mono text-sky-400">1.00x</td>
                  <td class="px-3.5 py-2.5 text-slate-400">Timed triage &amp; accuracy streaks</td>
                </tr>
                <tr>
                  <td class="px-3.5 py-2.5 font-semibold text-white">Zen Training</td>
                  <td class="px-3.5 py-2.5 font-mono text-emerald-400">Untimed</td>
                  <td class="px-3.5 py-2.5 font-mono text-slate-300">0.75x</td>
                  <td class="px-3.5 py-2.5 text-slate-400">Learning IOCs with hints enabled</td>
                </tr>
                <tr>
                  <td class="px-3.5 py-2.5 font-semibold text-white">Squad Co-Op</td>
                  <td class="px-3.5 py-2.5 font-mono text-slate-400">2–4 Analysts</td>
                  <td class="px-3.5 py-2.5 font-mono text-amber-300">1.25x</td>
                  <td class="px-3.5 py-2.5 text-slate-400">Shared defense with live chat</td>
                </tr>
              </tbody>
              </table>
            </div>
          </div>

          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                How to Play &amp; Win
              </span>
              <span class="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                Tip: Start in Zen Training
              </span>
            </div>
            <div class="grid gap-2.5 sm:grid-cols-3">
              <div class="rounded-md border border-slate-800/90 bg-[#090d16]/90 p-3">
                <div class="font-mono text-[10px] font-semibold text-sky-400">01 &middot; SPOT THE CLUE</div>
                <p class="mt-1 text-xs leading-relaxed text-slate-300">
                  Check the pulsing Target node, read the Raw Event Log, and scan Observed Indicators.
                </p>
              </div>
              <div class="rounded-md border border-slate-800/90 bg-[#090d16]/90 p-3">
                <div class="font-mono text-[10px] font-semibold text-emerald-400">02 &middot; PICK THE FIX</div>
                <p class="mt-1 text-xs leading-relaxed text-slate-300">
                  Click a Mitigation Playbook or press <span class="kbd">1</span>–<span class="kbd">4</span>. Press <span class="kbd">H</span> for a hint.
                </p>
              </div>
              <div class="rounded-md border border-slate-800/90 bg-[#090d16]/90 p-3">
                <div class="font-mono text-[10px] font-semibold text-amber-300">03 &middot; SURVIVE &amp; WIN</div>
                <p class="mt-1 text-xs leading-relaxed text-slate-300">
                  Contain all waves while keeping Global Integrity above 0% to earn XP and badges.
                </p>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-4 text-xs">
            <a routerLink="/leaderboard" class="font-medium text-slate-300 hover:text-white">
              View Global Leaderboard &rarr;
            </a>
            <span class="text-slate-700">|</span>
            <a routerLink="/cheatsheets" class="font-medium text-slate-300 hover:text-white">
              Browse Defense Cheatsheets &rarr;
            </a>
            <span class="text-slate-700">|</span>
            <a routerLink="/about" class="font-medium text-sky-400 hover:text-sky-300">
              About Developer &rarr;
            </a>
          </div>
        </section>

        <section appTilt3d [tiltIntensity]="3" class="panel panel-3d min-w-0 rounded-xl p-4 sm:p-6 lg:col-span-5">
          @if (auth.pendingChallenge(); as challenge) {
            <div class="space-y-4">
              <div class="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div class="font-mono text-[11px] uppercase tracking-wider text-sky-400">
                    @if (challenge.purpose === 'register') {
                      Account Verification
                    } @else if (challenge.purpose === 'forgot-password') {
                      Password Reset
                    } @else {
                      Sign-In Verification
                    }
                  </div>
                  <h2 class="mt-0.5 text-lg font-semibold text-white">Enter 6-digit Gmail OTP</h2>
                  <p class="mt-1 text-xs text-slate-400">
                    Verification code sent to
                    <span class="font-mono text-slate-200">{{ challenge.emailMasked }}</span>.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="cancelOtpFlow()"
                  class="text-xs font-medium text-slate-400 hover:text-white"
                >
                  Back
                </button>
              </div>

              @if (challenge.deliveryMode === 'console-dev') {
                <div class="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  SMTP credentials not configured in dev: check the server console for your 6-digit code.
                </div>
              }

              @if (auth.notice()) {
                <div class="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  {{ auth.notice() }}
                </div>
              }

              @if (auth.error()) {
                <div
                  role="alert"
                  class="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  {{ auth.error() }}
                </div>
              }

              @if (challenge.purpose === 'forgot-password') {
                <form [formGroup]="resetPasswordForm" (ngSubmit)="submitResetPassword()" class="space-y-4">
                  <div>
                    <label for="reset-otp" class="mb-1.5 block text-xs font-medium text-slate-300">
                      6-digit OTP
                    </label>
                    <input
                      id="reset-otp"
                      type="text"
                      inputmode="numeric"
                      autocomplete="one-time-code"
                      maxlength="6"
                      formControlName="otp"
                      placeholder="123456"
                      class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-center font-mono text-lg tracking-[0.35em] text-white placeholder-slate-600 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label for="reset-new-password" class="mb-1.5 block text-xs font-medium text-slate-300">
                      New password (8+ characters)
                    </label>
                    <input
                      id="reset-new-password"
                      type="password"
                      formControlName="newPassword"
                      placeholder="Enter new password"
                      class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    [disabled]="resetPasswordForm.invalid || auth.loading()"
                    class="btn-glow-primary h-10 w-full rounded-md px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {{ auth.loading() ? 'Resetting password...' : 'Verify OTP & Reset Password' }}
                  </button>
                </form>
              } @else {
                <form [formGroup]="otpForm" (ngSubmit)="submitOtp()" class="space-y-4">
                  <div>
                    <label for="verify-otp" class="mb-1.5 block text-xs font-medium text-slate-300">
                      6-digit OTP
                    </label>
                    <input
                      id="verify-otp"
                      type="text"
                      inputmode="numeric"
                      autocomplete="one-time-code"
                      maxlength="6"
                      formControlName="otp"
                      placeholder="123456"
                      class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-center font-mono text-lg tracking-[0.35em] text-white placeholder-slate-600 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    [disabled]="otpForm.invalid || auth.loading()"
                    class="btn-glow-primary h-10 w-full rounded-md px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {{
                      auth.loading()
                        ? 'Verifying...'
                        : challenge.purpose === 'register'
                          ? 'Verify Gmail & Create Account'
                          : 'Verify Gmail & Sign In'
                    }}
                  </button>
                </form>
              }

              <div class="flex items-center justify-between pt-1 text-xs">
                <span class="font-mono tabular-nums text-slate-500">
                  Expires in {{ formatTimer(otpExpiresLeft()) }}
                </span>
                <button
                  type="button"
                  [disabled]="resendCooldownLeft() > 0 || auth.loading()"
                  (click)="triggerResendOtp()"
                  class="font-medium text-sky-400 hover:text-sky-300 disabled:cursor-not-allowed disabled:text-slate-600"
                >
                  @if (resendCooldownLeft() > 0) {
                    Resend in {{ resendCooldownLeft() }}s
                  } @else {
                    Resend OTP
                  }
                </button>
              </div>
            </div>
          } @else {
            <div class="mb-5 grid grid-cols-2 rounded-lg border border-slate-800 bg-[#090d16] p-1">
              <button
                type="button"
                (click)="switchMode('login')"
                class="rounded-md py-1.5 text-xs font-semibold transition"
                [class]="mode() !== 'register' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'"
              >
                Sign In
              </button>
              <button
                type="button"
                (click)="switchMode('register')"
                class="rounded-md py-1.5 text-xs font-semibold transition"
                [class]="mode() === 'register' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'"
              >
                Create Account
              </button>
            </div>

            @if (auth.notice()) {
              <div class="mb-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                {{ auth.notice() }}
              </div>
            }

            @if (auth.error()) {
              <div
                role="alert"
                class="mb-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                {{ auth.error() }}
              </div>
            }

            @if (mode() === 'login') {
              <form [formGroup]="loginForm" (ngSubmit)="submitLogin()" class="space-y-4">
                <div>
                  <label for="login-identifier" class="mb-1.5 block text-xs font-medium text-slate-300">
                    Gmail / Email or username
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    formControlName="identifier"
                    placeholder="you@gmail.com or username"
                    class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <div class="mb-1.5 flex items-center justify-between">
                    <label for="login-password" class="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      (click)="switchMode('forgot')"
                      class="text-xs font-medium text-sky-400 hover:text-sky-300"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    formControlName="password"
                    placeholder="Minimum 8 characters"
                    class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  [disabled]="loginForm.invalid || auth.loading()"
                  class="btn-glow-primary h-10 w-full rounded-md px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {{ auth.loading() ? 'Sending Gmail OTP...' : 'Continue with Gmail OTP' }}
                </button>

                <button
                  type="button"
                  [disabled]="auth.loading()"
                  (click)="triggerDemoLogin()"
                  class="h-9 w-full rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Demo Login (1-Click Instant Preview)
                </button>
              </form>
            } @else if (mode() === 'forgot') {
              <form [formGroup]="forgotForm" (ngSubmit)="submitForgot()" class="space-y-4">
                <div>
                  <h2 class="text-base font-semibold text-white">Reset password via Gmail OTP</h2>
                  <p class="mt-1 text-xs text-slate-400">
                    Enter your registered Gmail address or username to receive a reset code.
                  </p>
                </div>

                <div>
                  <label for="forgot-identifier" class="mb-1.5 block text-xs font-medium text-slate-300">
                    Registered Gmail / Email or username
                  </label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    formControlName="identifier"
                    placeholder="you@gmail.com"
                    class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  [disabled]="forgotForm.invalid || auth.loading()"
                  class="btn-glow-primary h-10 w-full rounded-md px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {{ auth.loading() ? 'Sending reset OTP...' : 'Send Reset OTP to Gmail' }}
                </button>

                <button
                  type="button"
                  (click)="switchMode('login')"
                  class="w-full text-center text-xs font-medium text-slate-400 hover:text-white"
                >
                  Back to Sign In
                </button>
              </form>
            } @else {
              <form [formGroup]="registerForm" (ngSubmit)="submitRegister()" class="space-y-4">
                <div class="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label for="reg-username" class="mb-1.5 block text-xs font-medium text-slate-300">
                      Username
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      formControlName="username"
                      placeholder="zero_warden"
                      class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="reg-callsign" class="mb-1.5 block text-xs font-medium text-slate-300">
                      Display callsign
                    </label>
                    <input
                      id="reg-callsign"
                      type="text"
                      formControlName="callsign"
                      placeholder="Valkyrie-01"
                      class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label for="reg-email" class="mb-1.5 block text-xs font-medium text-slate-300">
                    Gmail / Email address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    formControlName="email"
                    placeholder="you@gmail.com"
                    class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label for="reg-password" class="mb-1.5 block text-xs font-medium text-slate-300">
                    Password (8+ characters)
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    formControlName="password"
                    placeholder="Create a strong password"
                    class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label for="reg-avatar" class="mb-1.5 block text-xs font-medium text-slate-300">
                    Role Badge
                  </label>
                  <select
                    id="reg-avatar"
                    formControlName="avatarCode"
                    class="h-10 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                  >
                    @for (avatar of avatarOptions; track avatar.code) {
                      <option [value]="avatar.code">{{ avatar.label }}</option>
                    }
                  </select>
                </div>

                <button
                  type="submit"
                  [disabled]="registerForm.invalid || auth.loading()"
                  class="btn-glow-primary h-10 w-full rounded-md px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {{ auth.loading() ? 'Sending verification OTP...' : 'Send Verification OTP' }}
                </button>
              </form>
            }
          }

          <div class="mt-5 border-t border-slate-800 pt-3.5">
            <button
              type="button"
              (click)="showServerConfig.set(!showServerConfig())"
              class="flex w-full items-center justify-between gap-2 text-xs text-slate-500 hover:text-slate-300"
            >
              <span class="truncate font-mono">API Endpoint</span>
              <span class="shrink-0">{{ showServerConfig() ? 'Hide' : 'Configure' }}</span>
            </button>

            @if (showServerConfig()) {
              <div class="mt-3 space-y-2">
                <input
                  type="url"
                  [value]="serverUrlDraft()"
                  (input)="onServerUrlInput($event)"
                  placeholder="http://10.0.2.2:5000 or https://api.example.com"
                  class="h-9 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 font-mono text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <div class="flex gap-2">
                  <button
                    type="button"
                    (click)="saveServerOrigin()"
                    class="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    (click)="resetServerOrigin()"
                    class="rounded-md border border-slate-800 px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                  >
                    Reset
                  </button>
                </div>
              </div>
            }
          </div>
        </section>
      </div>
    </div>
  `,
})
export class LandingComponent implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly gameState = inject(GameStateService);
  protected readonly auth = inject(AuthService);
  protected readonly backend = inject(BackendConfigService);

  protected readonly mode = signal<'login' | 'register' | 'forgot'>('login');
  protected readonly showServerConfig = signal<boolean>(this.backend.isNativeMobile);
  protected readonly serverUrlDraft = signal<string>(this.backend.customOrigin());
  protected readonly otpExpiresLeft = signal<number>(0);
  protected readonly resendCooldownLeft = signal<number>(0);

  private otpTimerHandle: ReturnType<typeof setInterval> | null = null;

  protected readonly avatarOptions: Array<{ code: AvatarCode; label: string }> = [
    { code: 'CYBER_SENTINEL', label: 'Cyber Sentinel' },
    { code: 'NET_RUNNER', label: 'Net Runner' },
    { code: 'PACKET_WARDEN', label: 'Packet Warden' },
    { code: 'ZERO_DAY_HUNTER', label: 'Zero-Day Hunter' },
  ];

  protected readonly loginForm = this.fb.nonNullable.group({
    identifier: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly forgotForm = this.fb.nonNullable.group({
    identifier: ['', [Validators.required, Validators.minLength(3)]],
  });

  protected readonly registerForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(24)]],
    callsign: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    avatarCode: ['CYBER_SENTINEL' as AvatarCode],
  });

  protected readonly otpForm = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  protected readonly resetPasswordForm = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  ngOnDestroy(): void {
    this.stopOtpTimers();
  }

  onServerUrlInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.serverUrlDraft.set(input.value || '');
  }

  saveServerOrigin(): void {
    this.backend.setCustomOrigin(this.serverUrlDraft());
  }

  resetServerOrigin(): void {
    this.serverUrlDraft.set('');
    this.backend.setCustomOrigin('');
  }

  switchMode(next: 'login' | 'register' | 'forgot'): void {
    this.mode.set(next);
    this.auth.clearMessages();
  }

  cancelOtpFlow(): void {
    this.stopOtpTimers();
    this.otpForm.reset({ otp: '' });
    this.resetPasswordForm.reset({ otp: '', newPassword: '' });
    this.auth.clearPendingChallenge();
  }

  async submitLogin(): Promise<void> {
    if (this.loginForm.invalid) return;
    const ok = await this.auth.login(this.loginForm.getRawValue());
    if (ok) {
      this.otpForm.reset({ otp: '' });
      this.startOtpTimers();
    }
  }

  async triggerDemoLogin(): Promise<void> {
    const ok = await this.auth.demoLogin();
    if (ok) {
      this.gameState.init();
      await this.router.navigate(['/soc-console']);
    }
  }

  async submitRegister(): Promise<void> {
    if (this.registerForm.invalid) return;
    const val = this.registerForm.getRawValue();
    const ok = await this.auth.register({
      username: val.username,
      email: val.email,
      password: val.password,
      callsign: val.callsign || val.username,
      avatarCode: val.avatarCode,
    });
    if (ok) {
      this.otpForm.reset({ otp: '' });
      this.startOtpTimers();
    }
  }

  async submitForgot(): Promise<void> {
    if (this.forgotForm.invalid) return;
    const ok = await this.auth.requestPasswordReset(this.forgotForm.getRawValue().identifier);
    if (ok) {
      this.resetPasswordForm.reset({ otp: '', newPassword: '' });
      this.startOtpTimers();
    }
  }

  async submitOtp(): Promise<void> {
    if (this.otpForm.invalid) return;
    const ok = await this.auth.verifyOtp(this.otpForm.getRawValue().otp);
    if (ok) {
      this.stopOtpTimers();
      this.gameState.init();
      await this.router.navigate(['/lobby']);
    }
  }

  async submitResetPassword(): Promise<void> {
    if (this.resetPasswordForm.invalid) return;
    const { otp, newPassword } = this.resetPasswordForm.getRawValue();
    const ok = await this.auth.resetPasswordWithOtp(otp, newPassword);
    if (ok) {
      this.stopOtpTimers();
      this.resetPasswordForm.reset({ otp: '', newPassword: '' });
      this.mode.set('login');
    }
  }

  async triggerResendOtp(): Promise<void> {
    const ok = await this.auth.resendOtp();
    if (ok) {
      this.startOtpTimers();
    }
  }

  formatTimer(seconds: number): string {
    const safe = Math.max(0, seconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private startOtpTimers(): void {
    this.stopOtpTimers();
    const challenge = this.auth.pendingChallenge();
    if (!challenge) return;

    this.otpExpiresLeft.set(challenge.expiresInSeconds);
    this.resendCooldownLeft.set(challenge.resendCooldownSeconds);

    this.otpTimerHandle = setInterval(() => {
      this.otpExpiresLeft.update((v) => Math.max(0, v - 1));
      this.resendCooldownLeft.update((v) => Math.max(0, v - 1));
    }, 1000);
  }

  private stopOtpTimers(): void {
    if (this.otpTimerHandle) {
      clearInterval(this.otpTimerHandle);
      this.otpTimerHandle = null;
    }
  }
}
