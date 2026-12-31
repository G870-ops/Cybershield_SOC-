import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { Tilt3dDirective } from '../../shared/directives/tilt-3d.directive';

interface DeveloperLink {
  label: string;
  title: string;
  subtitle: string;
  href: string;
  external: boolean;
  accentClass: string;
  badgeText: string;
}

@Component({
  selector: 'app-about',
  imports: [RouterLink, Tilt3dDirective],
  template: `
    <div class="mx-auto max-w-6xl space-y-6 px-3 py-5 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            About Platform &amp; Developer
          </div>
          <h1 class="mt-1 text-3xl font-bold tracking-tight text-white">
            Meet the <span class="glow-text-sky text-sky-400">Architect</span>
          </h1>
          <p class="mt-1 text-xs text-slate-400 sm:text-sm">
            Built with production-grade full-stack engineering for interactive SOC incident response training.
          </p>
        </div>

        <a
          [routerLink]="auth.isAuthenticated() ? '/lobby' : '/'"
          class="rounded-md border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-400/60 hover:text-white"
        >
          {{ auth.isAuthenticated() ? 'Back to Workspace' : 'Back to Home' }}
        </a>
      </header>

      <section
        appTilt3d
        [tiltIntensity]="4"
        class="panel panel-3d rounded-2xl border-sky-500/30 p-6 sm:p-8"
      >
        <div class="grid gap-6 sm:gap-8 lg:grid-cols-12 lg:items-center">
          <div class="min-w-0 space-y-5 lg:col-span-5">
            <div class="flex items-center gap-4">
              <div
                class="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-sky-400/55 bg-[#090d16] shadow-[0_0_28px_-4px_rgba(56,189,248,0.65)]"
              >
                <img
                  src="developer-goutam.jpg"
                  alt="Goutam Gupta"
                  class="h-full w-full object-cover object-top"
                />
              </div>
              <div>
                <div class="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <span class="glow-dot-emerald h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                  Available for Engineering Roles
                </div>
                <h2 class="mt-1.5 text-2xl font-bold tracking-tight text-white">
                  Goutam Gupta
                </h2>
                <p class="text-xs font-medium text-sky-300">
                  Full-Stack MERN &amp; Angular Architect
                </p>
              </div>
            </div>

            <p class="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Designer and engineer behind CyberShield SOC — combining real-time Socket.IO telemetry, AI-assisted incident scenarios, Gmail OTP security flows, and an interactive 3D cyber-operations interface.
            </p>

            <div class="flex flex-wrap gap-2">
              <span class="rounded-md border border-slate-700/80 bg-[#090d16]/90 px-2.5 py-1 font-mono text-[11px] text-sky-300">
                Angular 22 Signals
              </span>
              <span class="rounded-md border border-slate-700/80 bg-[#090d16]/90 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                Node.js &amp; Express
              </span>
              <span class="rounded-md border border-slate-700/80 bg-[#090d16]/90 px-2.5 py-1 font-mono text-[11px] text-amber-300">
                MongoDB Atlas
              </span>
              <span class="rounded-md border border-slate-700/80 bg-[#090d16]/90 px-2.5 py-1 font-mono text-[11px] text-indigo-300">
                Socket.IO &amp; Gemini AI
              </span>
            </div>
          </div>

          <div class="grid min-w-0 gap-3 sm:grid-cols-2 lg:col-span-7">
            @for (item of developerLinks; track item.label) {
              <a
                appTilt3d
                [tiltIntensity]="5"
                [href]="item.href"
                [attr.target]="item.external ? '_blank' : null"
                [attr.rel]="item.external ? 'noopener noreferrer' : null"
                class="playbook-btn-3d panel-3d group flex flex-col justify-between rounded-xl p-4"
              >
                <div class="flex items-center justify-between gap-2">
                  <span
                    class="rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                    [class]="item.accentClass"
                  >
                    {{ item.badgeText }}
                  </span>
                  <span class="font-mono text-xs text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-sky-300">
                    Open &rarr;
                  </span>
                </div>

                <div class="mt-3">
                  <div class="text-xs font-medium text-slate-400">{{ item.label }}</div>
                  <div class="mt-0.5 break-words text-sm font-semibold text-white group-hover:text-sky-200">
                    {{ item.title }}
                  </div>
                  <div class="mt-1 truncate font-mono text-[11px] text-slate-400">
                    {{ item.subtitle }}
                  </div>
                </div>
              </a>
            }
          </div>
        </div>
      </section>

      <section class="grid gap-4 md:grid-cols-3">
        <article appTilt3d [tiltIntensity]="4" class="panel panel-3d rounded-xl p-5 space-y-2">
          <div class="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Real-Time SOC Engine
          </div>
          <h3 class="text-base font-semibold text-white">Live Incident Simulation</h3>
          <p class="text-xs leading-relaxed text-slate-400">
            Server-authoritative wave validation, SLA timers, node integrity tracking, and multiplayer Squad Co-Op rooms over WebSockets.
          </p>
        </article>

        <article appTilt3d [tiltIntensity]="4" class="panel panel-3d rounded-xl p-5 space-y-2">
          <div class="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Security-First Auth
          </div>
          <h3 class="text-base font-semibold text-white">Gmail OTP Verification</h3>
          <p class="text-xs leading-relaxed text-slate-400">
            6-digit Gmail OTP enforcement for registration, sign-in, and password reset with JWT session protection and rate limiting.
          </p>
        </article>

        <article appTilt3d [tiltIntensity]="4" class="panel panel-3d rounded-xl p-5 space-y-2">
          <div class="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            AI &amp; Field Manual
          </div>
          <h3 class="text-base font-semibold text-white">Actionable Remediation</h3>
          <p class="text-xs leading-relaxed text-slate-400">
            Gemini-powered attack logs paired with curated fallback scenarios, post-match debrief reports, and offline defense cheatsheets.
          </p>
        </article>
      </section>
    </div>
  `,
})
export class AboutComponent {
  protected readonly auth = inject(AuthService);

  protected readonly developerLinks: DeveloperLink[] = [
    {
      label: 'Gmail',
      title: 'goutamgupta893@gmail.com',
      subtitle: 'Direct email contact',
      href: 'mailto:goutamgupta893@gmail.com',
      external: false,
      accentClass: 'bg-rose-500/15 text-rose-300',
      badgeText: 'EMAIL',
    },
    {
      label: 'GitHub',
      title: 'github.com/G870-ops',
      subtitle: 'Repositories & open-source code',
      href: 'https://github.com/G870-ops',
      external: true,
      accentClass: 'bg-slate-700/70 text-slate-200',
      badgeText: 'GITHUB',
    },
    {
      label: 'Portfolio',
      title: 'Goutam Gupta | Full-Stack MERN Architect & Engineer',
      subtitle: 'portfolio-goutam-gupta.vercel.app',
      href: 'https://portfolio-goutam-gupta.vercel.app/',
      external: true,
      accentClass: 'bg-sky-500/15 text-sky-300',
      badgeText: 'PORTFOLIO',
    },
    {
      label: 'LinkedIn',
      title: 'Goutam Gupta',
      subtitle: 'linkedin.com/in/goutam-gupta-0b8422279',
      href: 'https://www.linkedin.com/in/goutam-gupta-0b8422279',
      external: true,
      accentClass: 'bg-indigo-500/15 text-indigo-300',
      badgeText: 'LINKEDIN',
    },
  ];
}
