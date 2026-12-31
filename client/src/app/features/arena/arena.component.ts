import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SocNodeId } from '../../core/models/game.model';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { GameStateService } from '../../core/services/game-state.service';

interface NodeDisplayMeta {
  id: SocNodeId;
  name: string;
  short: string;
  role: string;
}

@Component({
  selector: 'app-arena',
  imports: [ReactiveFormsModule, RouterLink, DatePipe],
  host: {
    '(window:keydown)': 'onKeydown($event)',
  },
  template: `
    <div class="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-5 lg:px-8">
      @if (!gameState.room()) {
        <div class="panel mx-auto max-w-md rounded-lg p-7 text-center space-y-3">
          <h1 class="text-lg font-semibold text-white">No Active Shift</h1>
          <p class="text-xs text-slate-400">
            Start a Solo, Zen, or Squad session from the workspace to open live telemetry.
          </p>
          <a
            routerLink="/lobby"
            class="inline-block rounded-md bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Back to Workspace
          </a>
        </div>
      } @else {
        @let room = gameState.room()!;

        @if (gameState.error()) {
          <div
            role="alert"
            class="flex items-center justify-between rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200"
          >
            <span>{{ gameState.error() }}</span>
            <button
              type="button"
              (click)="gameState.clearError()"
              class="font-medium text-rose-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        }

        <header class="panel rounded-lg p-3.5">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-3 text-xs">
              <span class="rounded border border-slate-700 bg-[#090d16] px-2.5 py-1 font-mono font-semibold text-sky-400">
                {{ room.matchCode }}
              </span>
              <span class="font-medium capitalize text-slate-200">
                {{ room.mode }} &middot; {{ room.difficulty }}
              </span>
              <span class="text-slate-600">|</span>
              <span class="font-mono tabular-nums text-slate-300">
                Wave <strong class="text-white">{{ room.currentWaveIndex }}</strong> / {{ room.totalWaves }}
                <span class="text-slate-500">({{ room.wavesCleared }} contained)</span>
              </span>
            </div>

            <div class="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:gap-4">
              <div class="min-w-[140px] flex-1 sm:min-w-[170px] sm:flex-none">
                <div class="mb-1 flex justify-between text-[11px]">
                  <span class="text-slate-400">Global Integrity</span>
                  <span class="font-mono font-semibold tabular-nums" [class]="integrityTextClass(room.globalIntegrity)">
                    {{ room.globalIntegrity }}%
                  </span>
                </div>
                <div class="h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    [class]="integrityBarClass(room.globalIntegrity)"
                    [style.width.%]="room.globalIntegrity"
                  ></div>
                </div>
              </div>

              @if (gameState.timeLeftSeconds() !== null) {
                <div class="min-w-[84px] rounded-md border border-slate-800 bg-[#090d16] px-2.5 py-1 text-right">
                  <div class="text-[10px] uppercase tracking-wide text-slate-500">SLA</div>
                  <div
                    class="font-mono text-sm font-bold tabular-nums"
                    [class]="(gameState.timeLeftSeconds() ?? 30) <= 8 ? 'text-rose-400' : 'text-slate-100'"
                  >
                    {{ gameState.timeLeftSeconds() }}s
                  </div>
                </div>
              } @else if (room.mode === 'zen') {
                <span class="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                  Untimed · Safe
                </span>
              }

              <button
                type="button"
                (click)="showGuide.set(!showGuide())"
                class="inline-flex items-center gap-1.5 rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition hover:border-sky-400 hover:text-white"
              >
                <span class="kbd">?</span>
                <span>{{ showGuide() ? 'Hide Guide' : 'How to Win' }}</span>
              </button>

              @if (!confirmingAbort()) {
                <button
                  type="button"
                  (click)="confirmingAbort.set(true)"
                  class="rounded-md border border-slate-700 bg-transparent px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                >
                  End Shift
                </button>
              } @else {
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="confirmAbort()"
                    class="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    (click)="confirmingAbort.set(false)"
                    class="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              }
            </div>
          </div>

          @if (gameState.activeWave()?.timeLimitMs) {
            <div class="mt-2.5 h-1 overflow-hidden rounded-full bg-slate-800">
              <div
                class="h-full transition-all duration-200"
                [class]="gameState.countdownPercent() <= 25 ? 'bg-rose-500' : 'bg-sky-500'"
                [style.width.%]="gameState.countdownPercent()"
              ></div>
            </div>
          }
        </header>

        @if (showGuide()) {
          <section class="panel rounded-lg border-sky-500/35 p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Analyst Quick-Win Guide
                </span>
                <span class="text-xs text-slate-400">
                  Spot the indicator in the log &rarr; press <span class="kbd">1</span>–<span class="kbd">4</span> (or <span class="kbd">H</span> for a hint)
                </span>
              </div>
              <button
                type="button"
                (click)="showGuide.set(false)"
                class="text-xs font-medium text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <div class="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
              <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-2.5">
                <div class="font-mono text-[10px] font-semibold text-amber-300">PHISHING</div>
                <div class="mt-0.5 text-slate-300">SPF/DKIM fail, spoofed domain &rarr; <strong>Quarantine &amp; block sender</strong></div>
              </div>
              <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-2.5">
                <div class="font-mono text-[10px] font-semibold text-rose-300">SQL INJECTION</div>
                <div class="mt-0.5 text-slate-300">UNION SELECT, pg_sleep, OR 1=1 &rarr; <strong>Parameterized queries / WAF</strong></div>
              </div>
              <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-2.5">
                <div class="font-mono text-[10px] font-semibold text-sky-300">XSS</div>
                <div class="mt-0.5 text-slate-300">&lt;script&gt;, onerror=, cookie theft &rarr; <strong>Encode output &amp; strict CSP</strong></div>
              </div>
              <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-2.5">
                <div class="font-mono text-[10px] font-semibold text-emerald-300">DDoS</div>
                <div class="mt-0.5 text-slate-300">SYN/HTTP flood from botnet &rarr; <strong>Rate limit &amp; edge scrubbing</strong></div>
              </div>
              <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-2.5">
                <div class="font-mono text-[10px] font-semibold text-indigo-300">BRUTE FORCE</div>
                <div class="mt-0.5 text-slate-300">Rapid failed logins / SSH &rarr; <strong>Block IP, lock &amp; enforce MFA</strong></div>
              </div>
            </div>
          </section>
        }

        <section aria-label="Infrastructure Health" class="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
          @for (node of socNodes; track node.id) {
            @let hp = room.nodeHealth[node.id];
            @let targeted = currentTargetNode() === node.id;
            <div
              class="panel node-card-3d rounded-lg p-3 transition"
              [class]="targeted ? 'node-card-targeted bg-rose-950/25' : ''"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono text-[10px] font-semibold text-slate-400">{{ node.short }}</span>
                    @if (targeted) {
                      <span class="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-300 uppercase">
                        Target
                      </span>
                    }
                  </div>
                  <div class="truncate text-xs font-semibold text-white">{{ node.name }}</div>
                </div>
                <span class="font-mono text-sm font-semibold tabular-nums" [class]="integrityTextClass(hp)">
                  {{ hp }}%
                </span>
              </div>
              <div class="mt-2 h-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  [class]="integrityBarClass(hp)"
                  [style.width.%]="hp"
                ></div>
              </div>
            </div>
          }
        </section>

        <div class="grid gap-4 sm:gap-5 lg:grid-cols-12">
          <main class="min-w-0 space-y-4 lg:col-span-8">
            @if (gameState.activeWave(); as wave) {
              <section class="panel rounded-lg p-5 space-y-4" aria-live="polite">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="space-y-1.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        class="rounded px-2 py-0.5 font-mono text-[11px] font-semibold uppercase"
                        [class]="severityBadgeClass(wave.severity)"
                      >
                        {{ wave.severity }}
                      </span>
                      <span class="rounded border border-slate-700 bg-[#090d16] px-2 py-0.5 font-mono text-[11px] text-slate-200">
                        {{ wave.attackType }}
                      </span>
                      <span class="font-mono text-[11px] text-slate-500">
                        {{ wave.aiSource === 'gemini' ? 'ai-generated' : 'curated' }}
                      </span>
                    </div>
                    <h1 class="text-lg font-semibold text-white">{{ wave.title }}</h1>
                  </div>

                  @if (room.allowHints) {
                    <button
                      type="button"
                      (click)="gameState.requestHint()"
                      class="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#090d16] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
                    >
                      <span class="kbd">H</span>
                      <span>Hint</span>
                    </button>
                  }
                </div>

                @if (gameState.activeHint()) {
                  <div class="rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                    <strong class="font-semibold">Hint:</strong> {{ gameState.activeHint() }}
                  </div>
                }

                <div class="log-viewer overflow-hidden rounded-md">
                  <div class="flex items-center justify-between border-b border-slate-800 bg-[#0d121d] px-3 py-1.5 text-[11px] text-slate-400">
                    <span class="font-mono">
                      {{ wave.targetNodeMeta?.shortName || wave.targetNode }} &middot; Raw Event Log
                    </span>
                    <button
                      type="button"
                      (click)="copyLog(wave.logPayload)"
                      class="font-mono text-[11px] text-slate-400 hover:text-white"
                    >
                      {{ copiedLog() ? 'Copied' : 'Copy log' }}
                    </button>
                  </div>
                  <div class="overflow-x-auto px-3 py-2.5 font-mono text-xs leading-relaxed text-slate-200">
                    @for (line of logLines(); track $index) {
                      <div class="flex">
                        <span class="mr-3 w-5 shrink-0 select-none text-right text-slate-600">{{ $index + 1 }}</span>
                        <span class="whitespace-pre-wrap break-all">{{ line }}</span>
                      </div>
                    }
                  </div>
                </div>

                <div>
                  <h2 class="mb-1.5 text-xs font-medium text-slate-400">Observed Indicators</h2>
                  <ul class="space-y-1">
                    @for (ioc of wave.indicators; track ioc) {
                      <li class="flex items-start gap-2 text-xs text-slate-300">
                        <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500"></span>
                        <span>{{ ioc }}</span>
                      </li>
                    }
                  </ul>
                </div>

                <div class="pt-1">
                  <div class="mb-2.5 flex items-center justify-between">
                    <h2 class="text-xs font-medium text-slate-400">Select Mitigation Playbook</h2>
                    <span class="hidden text-[11px] text-slate-500 sm:inline">
                      Press <span class="kbd">1</span>–<span class="kbd">4</span> to execute
                    </span>
                  </div>
                  <div class="grid gap-2.5 sm:grid-cols-2">
                    @for (opt of wave.options; track opt.id; let idx = $index) {
                      <button
                        type="button"
                        [disabled]="gameState.busy()"
                        (click)="gameState.submitMitigation(opt.id)"
                        class="playbook-btn-3d group flex flex-col justify-between rounded-md p-3.5 text-left disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <div>
                          <div class="mb-1.5 flex items-center justify-between gap-2">
                            <span class="font-mono text-[10px] uppercase text-slate-400">
                              {{ opt.category }}
                            </span>
                            <span class="kbd">{{ idx + 1 }}</span>
                          </div>
                          <div class="text-sm font-semibold text-white group-hover:text-sky-200">
                            {{ opt.label }}
                          </div>
                          <p class="mt-1 text-xs leading-relaxed text-slate-400">
                            {{ opt.description }}
                          </p>
                        </div>
                      </button>
                    }
                  </div>
                </div>
              </section>
            } @else if (gameState.lastWaveResult(); as res) {
              <section
                aria-live="polite"
                class="panel rounded-lg p-5 space-y-4"
                [class]="res.isCorrect ? 'border-emerald-500/40' : 'border-rose-500/40'"
              >
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5">
                    <span
                      class="rounded px-2.5 py-0.5 font-mono text-xs font-semibold uppercase"
                      [class]="res.isCorrect ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'"
                    >
                      {{ res.isCorrect ? 'Contained' : res.timedOut ? 'Timed out' : 'Missed' }}
                    </span>
                    <span class="font-mono text-xs text-slate-400">Wave {{ res.waveNumber }}</span>
                  </div>

                  <div class="flex items-center gap-3 font-mono text-xs tabular-nums">
                    @if (res.xpAwarded > 0) {
                      <span class="text-sky-400 font-semibold">+{{ res.xpAwarded }} XP</span>
                    }
                    @if (res.responseTimeMs) {
                      <span class="text-slate-400">{{ res.responseTimeMs }} ms</span>
                    }
                    @if (res.integrityDelta < 0) {
                      <span class="font-semibold text-rose-400">{{ res.integrityDelta }}% integrity</span>
                    }
                  </div>
                </div>

                <div>
                  <h2 class="text-base font-semibold text-white">{{ res.title }}</h2>
                  @if (res.resolvedByCallsign) {
                    <p class="mt-0.5 text-xs text-slate-400">
                      Handled by <span class="font-medium text-slate-200">{{ res.resolvedByCallsign }}</span>
                    </p>
                  }
                </div>

                <div class="rounded-md border border-slate-800 bg-[#090d16] p-4 space-y-2">
                  <div class="text-xs font-semibold text-emerald-300">
                    Correct Playbook: {{ res.correctActionLabel }}
                  </div>
                  <p class="text-xs leading-relaxed text-slate-300 sm:text-sm">{{ res.aiExplanation }}</p>
                  @if (res.mitigationTip) {
                    <p class="border-t border-slate-800 pt-2 text-xs text-slate-400">
                      <strong class="text-slate-200">Hardening note:</strong> {{ res.mitigationTip }}
                    </p>
                  }
                </div>

                @if (res.hasNextWave) {
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <span class="text-xs text-slate-400">
                      @if (res.autoAdvanceMs) {
                        Next incident loads automatically or press <span class="kbd">Enter</span>.
                      } @else {
                        Zen Practice: advance whenever ready.
                      }
                    </span>

                    @if (room.mode !== 'squad' || gameState.isHost()) {
                      <button
                        type="button"
                        [disabled]="gameState.busy()"
                        (click)="gameState.advanceWave()"
                        class="rounded-md bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                      >
                        Next Wave &rarr;
                      </button>
                    }
                  </div>
                }
              </section>
            } @else {
              <div class="panel rounded-lg p-8 text-center font-mono text-xs text-slate-400">
                Loading next incident...
              </div>
            }
          </main>

          <aside class="space-y-4 lg:col-span-4">
            <section class="panel overflow-hidden rounded-lg">
              <div class="border-b border-slate-800 px-4 py-2.5">
                <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Analysts
                </h2>
              </div>
              <div class="divide-y divide-slate-800/80">
                @for (p of room.players; track p.userId) {
                  <div class="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div>
                      <div class="flex items-center gap-1.5">
                        <span
                          class="h-1.5 w-1.5 rounded-full"
                          [class]="p.connected ? 'bg-emerald-400' : 'bg-slate-600'"
                        ></span>
                        <span class="font-medium text-white">{{ p.callsign }}</span>
                      </div>
                      <div class="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                        {{ p.correctCount }}/{{ p.attemptCount }} ({{ p.accuracy }}%) &middot; {{ p.streak }}x
                      </div>
                    </div>
                    <span class="font-mono font-semibold tabular-nums text-sky-400">+{{ p.xpEarned }} XP</span>
                  </div>
                }
              </div>
            </section>

            @if (room.mode === 'squad') {
              <section class="panel rounded-lg p-4 space-y-3">
                <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Squad Chat
                </h2>
                <div class="max-h-52 space-y-2 overflow-y-auto pr-1">
                  @if (gameState.chatMessages().length === 0) {
                    <p class="text-xs text-slate-500">No messages yet.</p>
                  } @else {
                    @for (msg of gameState.chatMessages(); track msg.id) {
                      <div class="rounded border border-slate-800 bg-[#090d16] px-2.5 py-1.5 text-xs">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-medium text-sky-400">{{ msg.callsign }}</span>
                          <span class="font-mono text-[10px] text-slate-500">{{ msg.timestamp | date: 'shortTime' }}</span>
                        </div>
                        <p class="mt-0.5 text-slate-300">{{ msg.message }}</p>
                      </div>
                    }
                  }
                </div>

                <form [formGroup]="chatForm" (ngSubmit)="submitChat()" class="flex gap-2">
                  <input
                    type="text"
                    formControlName="message"
                    placeholder="Send note..."
                    class="h-8 flex-1 rounded-md border border-slate-700 bg-[#090d16] px-2.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    [disabled]="chatForm.invalid"
                    class="h-8 rounded-md bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    Send
                  </button>
                </form>
              </section>
            }

            <section class="panel overflow-hidden rounded-lg">
              <div class="border-b border-slate-800 px-4 py-2.5">
                <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Event Timeline
                </h2>
              </div>
              @if (gameState.waveHistory().length === 0) {
                <p class="p-4 text-xs text-slate-500">Waiting for first wave result...</p>
              } @else {
                <div class="max-h-60 divide-y divide-slate-800/80 overflow-y-auto">
                  @for (item of gameState.waveHistory(); track item.waveNumber) {
                    <div class="flex items-center justify-between px-4 py-2 text-xs">
                      <div class="truncate pr-2">
                        <span class="font-mono text-slate-500">#{{ item.waveNumber }}</span>
                        <span class="ml-1.5 font-medium text-slate-200">{{ item.attackType }}</span>
                      </div>
                      <span
                        class="font-mono text-[11px] font-semibold"
                        [class]="item.isCorrect ? 'text-emerald-400' : 'text-rose-400'"
                      >
                        {{ item.isCorrect ? 'CONTAINED' : 'HIT' }}
                      </span>
                    </div>
                  }
                </div>
              }
            </section>
          </aside>
        </div>
      }
    </div>
  `,
})
export class ArenaComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly gameState = inject(GameStateService);

  protected readonly confirmingAbort = signal<boolean>(false);
  protected readonly copiedLog = signal<boolean>(false);
  protected readonly showGuide = signal<boolean>(false);

  protected readonly socNodes: NodeDisplayMeta[] = [
    { id: 'authGateway', name: 'Auth Gateway', short: 'AUTH-GW', role: 'SSO, OAuth2 & MFA' },
    { id: 'coreDatabase', name: 'Core Database', short: 'CORE-DB', role: 'Primary Data Cluster' },
    { id: 'edgeFirewall', name: 'Edge Firewall', short: 'EDGE-FW', role: 'L3/L7 WAF & Scrubbing' },
    { id: 'mailRelay', name: 'Mail Relay', short: 'MAIL-MX', role: 'SMTP & Quarantine' },
  ];

  protected readonly currentTargetNode = computed(() => {
    return this.gameState.activeWave()?.targetNode || this.gameState.lastWaveResult()?.targetNode || null;
  });

  protected readonly logLines = computed(() => {
    const raw = this.gameState.activeWave()?.logPayload || '';
    return raw ? raw.split('\n') : [];
  });

  protected readonly chatForm = this.fb.nonNullable.group({
    message: ['', [Validators.required, Validators.maxLength(280)]],
  });

  ngOnInit(): void {
    this.gameState.init();
    if (this.gameState.room()?.mode === 'zen') {
      this.showGuide.set(true);
    }
    if (!this.gameState.room()) {
      this.api
        .getActiveSession()
        .then((session) => {
          if (session?.room) {
            this.gameState.rehydrateFromSnapshot(session);
            if (session.room.mode === 'zen') {
              this.showGuide.set(true);
            }
          }
        })
        .catch(() => {});
    }
  }

  onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
      return;
    }

    if (event.key === '?') {
      event.preventDefault();
      this.showGuide.set(!this.showGuide());
      return;
    }

    const wave = this.gameState.activeWave();
    if (wave && !this.gameState.busy()) {
      if (['1', '2', '3', '4'].includes(event.key)) {
        const option = wave.options[Number(event.key) - 1];
        if (option) {
          event.preventDefault();
          void this.gameState.submitMitigation(option.id);
        }
        return;
      }

      if ((event.key === 'h' || event.key === 'H') && this.gameState.room()?.allowHints) {
        event.preventDefault();
        void this.gameState.requestHint();
        return;
      }
    }

    const res = this.gameState.lastWaveResult();
    if (res?.hasNextWave && event.key === 'Enter' && !this.gameState.busy()) {
      const room = this.gameState.room();
      if (room && (room.mode !== 'squad' || this.gameState.isHost())) {
        event.preventDefault();
        void this.gameState.advanceWave();
      }
    }
  }

  async copyLog(logPayload: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(logPayload);
      this.copiedLog.set(true);
      setTimeout(() => this.copiedLog.set(false), 1800);
    } catch {
      
    }
  }

  async submitChat(): Promise<void> {
    if (this.chatForm.invalid) return;
    const msg = this.chatForm.getRawValue().message;
    this.chatForm.reset({ message: '' });
    await this.gameState.sendChat(msg);
  }

  async confirmAbort(): Promise<void> {
    this.confirmingAbort.set(false);
    await this.gameState.abortMatch();
    if (!this.gameState.latestMatch()) {
      await this.router.navigate(['/lobby']);
    }
  }

  integrityTextClass(value: number): string {
    if (value >= 70) return 'text-emerald-400';
    if (value >= 40) return 'text-amber-400';
    return 'text-rose-400';
  }

  integrityBarClass(value: number): string {
    if (value >= 70) return 'bg-emerald-500';
    if (value >= 40) return 'bg-amber-500';
    return 'bg-rose-500';
  }

  severityBadgeClass(severity: string): string {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-rose-500/20 text-rose-300';
      case 'HIGH':
        return 'bg-orange-500/20 text-orange-300';
      case 'MEDIUM':
        return 'bg-amber-500/20 text-amber-300';
      default:
        return 'bg-sky-500/20 text-sky-300';
    }
  }
}
