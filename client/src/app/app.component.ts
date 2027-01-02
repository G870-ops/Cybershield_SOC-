import { Component, OnInit, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { GameStateService } from './core/services/game-state.service';
import { PwaService } from './core/services/pwa.service';
import { SocketService } from './core/services/socket.service';
import { SoundService } from './core/services/sound.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="flex min-h-screen flex-col text-slate-100">
      <nav
        aria-label="Primary Navigation"
        class="nav-glass-3d sticky top-0 z-30"
      >
        <div class="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          <div class="flex min-w-0 items-center gap-3 sm:gap-6">
            <a
              [routerLink]="auth.isAuthenticated() ? '/lobby' : '/'"
              class="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-white"
            >
              <img src="favicon.svg" alt="CyberShield SOC" class="brand-orb-glow h-6 w-6 rounded" />
              <span>CyberShield <span class="glow-text-sky text-sky-400">SOC</span></span>
            </a>

            <div class="hidden items-center gap-1 sm:flex">
              @if (auth.isAuthenticated()) {
                <a
                  routerLink="/lobby"
                  routerLinkActive="bg-slate-800 text-white"
                  class="rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100"
                >
                  Workspace
                </a>
                <a
                  routerLink="/soc-console"
                  routerLinkActive="bg-slate-800 text-white"
                  class="rounded-md px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:text-white"
                >
                  SOC Console
                </a>
                @if (gameState.room()) {
                  <a
                    routerLink="/arena"
                    routerLinkActive="bg-slate-800 text-white"
                    class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-slate-800/70"
                  >
                    <span class="glow-dot-emerald h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                    Active Shift
                  </a>
                }
              }

              <a
                routerLink="/leaderboard"
                routerLinkActive="bg-slate-800 text-white"
                class="rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100"
              >
                Leaderboard
              </a>
              <a
                routerLink="/cheatsheets"
                routerLinkActive="bg-slate-800 text-white"
                class="rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100"
              >
                Field Manual
              </a>
              <a
                routerLink="/about"
                routerLinkActive="bg-slate-800 text-white"
                class="rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-100"
              >
                About
              </a>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            @if (!pwa.isOnline()) {
              <span class="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-300">
                Offline
              </span>
            }

            <button
              type="button"
              (click)="sound.toggle()"
              class="rounded-md border border-slate-800 bg-[#0f1522] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white sm:px-2.5 sm:text-xs"
              [attr.aria-pressed]="sound.enabled()"
            >
              {{ sound.enabled() ? 'Audio On' : 'Muted' }}
            </button>

            @if (pwa.canInstall()) {
              <button
                type="button"
                (click)="pwa.triggerInstall()"
                class="hidden rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:inline-flex"
              >
                Install App
              </button>
            }

            @if (auth.user(); as user) {
              <div class="hidden items-center gap-2 rounded-md border border-sky-500/25 bg-[#0f172a]/85 px-2.5 py-1 text-xs shadow-[0_0_16px_-6px_rgba(56,189,248,0.45)] md:flex">
                <span class="font-medium text-slate-200">{{ user.callsign }}</span>
                <span class="text-slate-600">/</span>
                <span class="font-mono tabular-nums text-sky-400">{{ user.xp }} XP</span>
              </div>
              <button
                type="button"
                (click)="signOut()"
                class="rounded-md border border-slate-800 bg-transparent px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:border-slate-700 hover:text-slate-100 sm:px-2.5 sm:text-xs"
              >
                Sign out
              </button>
            }
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 border-t border-slate-800/70 px-3 py-1.5 sm:hidden">
          <div class="flex min-w-0 items-center gap-1 overflow-x-auto">
            @if (auth.isAuthenticated()) {
              <a
                routerLink="/lobby"
                routerLinkActive="bg-slate-800 text-white"
                class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-slate-400"
              >
                Workspace
              </a>
              <a
                routerLink="/soc-console"
                routerLinkActive="bg-slate-800 text-white"
                class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-sky-300"
              >
                SOC Console
              </a>
              @if (gameState.room()) {
                <a
                  routerLink="/arena"
                  routerLinkActive="bg-slate-800 text-white"
                  class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-emerald-300"
                >
                  Active Shift
                </a>
              }
            }
            <a
              routerLink="/leaderboard"
              routerLinkActive="bg-slate-800 text-white"
              class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-slate-400"
            >
              Leaderboard
            </a>
            <a
              routerLink="/cheatsheets"
              routerLinkActive="bg-slate-800 text-white"
              class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-slate-400"
            >
              Field Manual
            </a>
            <a
              routerLink="/about"
              routerLinkActive="bg-slate-800 text-white"
              class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-slate-400"
            >
              About
            </a>
          </div>
          @if (auth.user(); as user) {
            <span class="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-sky-300">
              {{ user.xp }} XP
            </span>
          }
        </div>

        @if (pwa.updateAvailable()) {
          <div class="border-t border-sky-500/30 bg-sky-500/10 px-4 py-1.5 text-center text-xs text-sky-200">
            Update available.
            <button
              type="button"
              (click)="pwa.reloadForUpdate()"
              class="ml-2 font-semibold underline hover:text-white"
            >
              Reload
            </button>
          </div>
        }
      </nav>

      <div class="flex-1">
        <router-outlet />
      </div>

      <footer class="border-t border-slate-800/80 bg-[#090d16] px-4 py-4 text-center text-xs text-slate-500">
        CyberShield SOC &middot; Incident Response Training Platform
      </footer>
    </div>
  `,
})
export class AppComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly pwa = inject(PwaService);
  protected readonly gameState = inject(GameStateService);
  protected readonly sound = inject(SoundService);
  private readonly socket = inject(SocketService);

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.gameState.init();
      } else {
        this.gameState.clearSession();
        this.socket.disconnect();
      }
    });
  }

  ngOnInit(): void {
    this.pwa.init();
  }

  signOut(): void {
    this.gameState.clearSession();
    this.socket.disconnect();
    this.auth.logout();
  }
}
