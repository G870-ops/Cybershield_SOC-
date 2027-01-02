import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BadgeItem } from '../../core/models/auth.model';
import { MatchPlayerSummary, MatchRecord } from '../../core/models/game.model';
import { ApiService } from '../../core/services/api.service';
import { GameStateService } from '../../core/services/game-state.service';
import { Tilt3dDirective } from '../../shared/directives/tilt-3d.directive';

const BADGE_LABELS: Record<string, string> = {
  FIRST_WATCH: 'First Watch',
  ZERO_BREACH: 'Zero Breach Accuracy',
  IRON_PERIMETER: 'Iron Perimeter',
  SPEED_RESPONDER: 'Sub-4s Reflex',
  STREAK_HUNTER: 'Unbroken Chain',
  SQUAD_DEFENDER: 'Co-Op Sentinel',
  PHISH_BUSTER: 'Phish Hook Breaker',
  INJECTION_SHIELD: 'Sanitizer Architect',
  TRAFFIC_WARDEN: 'Perimeter Warden',
  CYBER_SENTINEL_PRIME: 'CyberSentinel Prime',
};

@Component({
  selector: 'app-debrief',
  imports: [RouterLink, DatePipe, Tilt3dDirective],
  template: `
    <div class="mx-auto max-w-6xl space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      @if (loading()) {
        <div class="panel rounded-lg p-8 text-center font-mono text-xs text-slate-400">
          Loading incident report...
        </div>
      } @else if (error()) {
        <div class="panel rounded-lg p-7 text-center space-y-3">
          <h1 class="text-lg font-semibold text-rose-300">Report Unavailable</h1>
          <p class="text-xs text-slate-400">{{ error() }}</p>
          <a
            routerLink="/lobby"
            class="inline-block rounded-md bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            Back to Workspace
          </a>
        </div>
      } @else if (match(); as m) {
        <section
          appTilt3d
          [tiltIntensity]="3"
          class="panel panel-3d rounded-lg p-6 space-y-5"
          [class]="m.outcome === 'victory' ? 'border-emerald-500/40' : m.outcome === 'breached' ? 'border-rose-500/40' : ''"
        >
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="rounded px-2 py-0.5 font-mono text-xs font-semibold uppercase"
                  [class]="m.outcome === 'victory' ? 'bg-emerald-500/15 text-emerald-300' : m.outcome === 'breached' ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-800 text-slate-300'"
                >
                  {{ m.outcome }}
                </span>
                <span class="font-mono text-xs text-sky-400">{{ m.matchCode }}</span>
                <span class="text-xs capitalize text-slate-400">{{ m.mode }} &middot; {{ m.difficulty }}</span>
              </div>
              <h1 class="text-2xl font-bold text-white">Incident Report</h1>
              <p class="text-xs text-slate-400">
                {{ m.completedAt | date: 'medium' }} &middot; Source: {{ m.aiSource }}
              </p>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                (click)="exportMarkdown(m)"
                class="rounded-md border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
              >
                Export .md
              </button>
              <button
                type="button"
                (click)="exportJson(m)"
                class="rounded-md border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
              >
                Export .json
              </button>
              <a
                routerLink="/lobby"
                class="btn-glow-primary rounded-md px-4 py-2 text-xs font-semibold"
              >
                New Session
              </a>
              <a
                routerLink="/leaderboard"
                class="rounded-md border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
              >
                Leaderboard
              </a>
              <a
                routerLink="/cheatsheets"
                class="rounded-md border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
              >
                Field Manual
              </a>
            </div>
          </div>

          @if (m.afterActionSummary) {
            <div class="rounded-md border border-slate-800 bg-[#090d16] px-4 py-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
              {{ m.afterActionSummary }}
            </div>
          }

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-md border border-slate-800 bg-[#090d16] p-3.5">
              <div class="text-xs text-slate-400">Final Integrity</div>
              <div class="mt-0.5 font-mono text-xl font-bold tabular-nums text-white">{{ m.finalIntegrity }}%</div>
            </div>
            <div class="rounded-md border border-slate-800 bg-[#090d16] p-3.5">
              <div class="text-xs text-slate-400">Contained Waves</div>
              <div class="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-400">
                {{ m.wavesCleared }} / {{ m.totalWaves }}
              </div>
            </div>
            <div class="rounded-md border border-slate-800 bg-[#090d16] p-3.5">
              <div class="text-xs text-slate-400">Duration</div>
              <div class="mt-0.5 font-mono text-xl font-bold tabular-nums text-white">{{ m.durationSeconds }}s</div>
            </div>
            <div class="rounded-md border border-slate-800 bg-[#090d16] p-3.5">
              <div class="text-xs text-slate-400">Analysts</div>
              <div class="mt-0.5 font-mono text-xl font-bold tabular-nums text-white">{{ m.players.length }}</div>
            </div>
          </div>
        </section>

        <div class="grid gap-5 lg:grid-cols-12">
          <section class="panel overflow-hidden rounded-lg lg:col-span-7">
            <div class="border-b border-slate-800 px-5 py-3">
              <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Analyst Performance
              </h2>
            </div>
            <div class="divide-y divide-slate-800/80">
              @for (p of m.players; track p.userId) {
                <div class="p-4 space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="text-sm font-semibold text-white">{{ p.callsign }}</div>
                      <div class="text-xs text-slate-400">
                        &#64;{{ p.username }}
                        @if (p.rankTitle) {
                          &middot; Lvl {{ p.level }} ({{ p.rankTitle }})
                        }
                      </div>
                    </div>
                    <span class="font-mono text-sm font-semibold tabular-nums text-sky-400">
                      +{{ p.xpEarned }} XP
                    </span>
                  </div>

                  <div class="flex flex-wrap gap-4 font-mono text-xs tabular-nums text-slate-400">
                    <span>Accuracy: <strong class="text-slate-200">{{ p.accuracy }}%</strong> ({{ p.correctCount }}/{{ p.attemptCount }})</span>
                    <span>Best reflex: <strong class="text-slate-200">{{ p.fastestResponseMs !== null ? p.fastestResponseMs + ' ms' : 'N/A' }}</strong></span>
                  </div>

                  @if (formatBadges(p).length > 0) {
                    <div class="flex flex-wrap gap-1.5 pt-1">
                      @for (b of formatBadges(p); track b) {
                        <span class="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                          Badge: {{ b }}
                        </span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </section>

          <section class="panel rounded-lg p-5 space-y-3 lg:col-span-5">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Node Health Snapshot
            </h2>
            <div class="space-y-3 pt-1">
              @for (node of nodeList; track node.key) {
                @let score = m.nodeHealthSnapshot[node.key];
                <div>
                  <div class="mb-1 flex justify-between text-xs">
                    <span class="text-slate-300">{{ node.label }}</span>
                    <span class="font-mono font-semibold tabular-nums text-white">{{ score }}%</span>
                  </div>
                  <div class="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      class="h-full rounded-full"
                      [class]="score >= 70 ? 'bg-emerald-500' : score >= 40 ? 'bg-amber-500' : 'bg-rose-500'"
                      [style.width.%]="score"
                    ></div>
                  </div>
                </div>
              }
            </div>
          </section>
        </div>

        <section class="panel rounded-lg p-5 space-y-4">
          <h2 class="text-sm font-semibold text-white">Wave Log Breakdown</h2>
          @if (m.waveLogs.length === 0) {
            <p class="text-xs text-slate-400">No waves were completed during this shift.</p>
          } @else {
            <div class="space-y-3">
              @for (w of m.waveLogs; track w.waveNumber) {
                <article
                  class="rounded-md border bg-[#090d16] p-4 space-y-3"
                  [class]="w.isCorrect ? 'border-slate-800' : 'border-rose-500/35'"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      <span class="font-mono font-semibold text-slate-400">#{{ w.waveNumber }}</span>
                      <span
                        class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                        [class]="w.isCorrect ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'"
                      >
                        {{ w.isCorrect ? 'Contained' : 'Missed' }}
                      </span>
                      <span class="font-mono text-slate-300">{{ w.attackType }} &rarr; {{ w.targetNode }}</span>
                      <span class="font-mono text-[11px] text-slate-500">{{ w.severity }}</span>
                    </div>
                    <div class="font-mono text-xs tabular-nums text-slate-400">
                      @if (w.responseTimeMs) {
                        <span>{{ w.responseTimeMs }} ms</span>
                      }
                      @if (w.xpAwarded > 0) {
                        <span class="ml-2 text-sky-400">+{{ w.xpAwarded }} XP</span>
                      }
                    </div>
                  </div>

                  <h3 class="text-sm font-semibold text-white">{{ w.title }}</h3>

                  <pre class="log-viewer overflow-x-auto whitespace-pre-wrap rounded p-3 font-mono text-xs text-slate-300">{{ w.logPayload }}</pre>

                  <div class="grid gap-2 text-xs sm:grid-cols-2">
                    <div class="rounded border border-slate-800 bg-[#0f1522] p-2.5">
                      <span class="text-slate-400">Expected playbook:</span>
                      <div class="mt-0.5 font-medium text-emerald-300">{{ w.correctActionLabel }}</div>
                    </div>
                    <div class="rounded border border-slate-800 bg-[#0f1522] p-2.5">
                      <span class="text-slate-400">Submitted action:</span>
                      <div class="mt-0.5 font-medium" [class]="w.isCorrect ? 'text-emerald-300' : 'text-rose-300'">
                        {{ w.selectedActionId || 'Timed out' }}
                      </div>
                    </div>
                  </div>

                  <p class="text-xs leading-relaxed text-slate-300">{{ w.aiExplanation }}</p>
                  @if (w.mitigationTip) {
                    <p class="text-xs text-slate-400">
                      <strong class="text-slate-200">Hardening note:</strong> {{ w.mitigationTip }}
                    </p>
                  }
                </article>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class DebriefComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly gameState = inject(GameStateService);

  protected readonly loading = signal<boolean>(true);
  protected readonly error = signal<string | null>(null);
  protected readonly match = signal<MatchRecord | null>(null);

  protected readonly nodeList = [
    { key: 'authGateway' as const, label: 'Auth Gateway (AUTH-GW)' },
    { key: 'coreDatabase' as const, label: 'Core Database (CORE-DB)' },
    { key: 'edgeFirewall' as const, label: 'Edge Firewall (EDGE-FW)' },
    { key: 'mailRelay' as const, label: 'Mail Relay (MAIL-MX)' },
  ];

  async ngOnInit(): Promise<void> {
    const idParam = this.route.snapshot.paramMap.get('id') || '';
    const cached = this.gameState.latestMatch();

    if (cached && (cached.matchId === idParam || cached.matchCode === idParam || cached.id === idParam)) {
      this.match.set(cached);
      this.loading.set(false);
      return;
    }

    try {
      const fetched = await this.api.getMatchByIdOrCode(idParam);
      this.match.set(fetched);
    } catch {
      this.error.set('Could not retrieve mission report.');
    } finally {
      this.loading.set(false);
    }
  }

  formatBadges(player: MatchPlayerSummary): string[] {
    return (player.unlockedBadges || []).map((b) =>
      typeof b === 'string' ? BADGE_LABELS[b] || b : (b as BadgeItem).name
    );
  }

  exportJson(match: MatchRecord): void {
    this.triggerDownload(
      `cybershield-${match.matchCode.toLowerCase()}.json`,
      JSON.stringify(match, null, 2),
      'application/json'
    );
  }

  exportMarkdown(match: MatchRecord): void {
    const lines = [
      `# CyberShield SOC Incident Report (${match.matchCode})`,
      '',
      `- **Outcome**: ${match.outcome.toUpperCase()}`,
      `- **Mode / Difficulty**: ${match.mode} / ${match.difficulty}`,
      `- **Final Integrity**: ${match.finalIntegrity}%`,
      `- **Waves Contained**: ${match.wavesCleared} / ${match.totalWaves}`,
      `- **Duration**: ${match.durationSeconds}s`,
      `- **Completed**: ${match.completedAt}`,
      '',
    ];

    if (match.afterActionSummary) {
      lines.push('## Summary', '', match.afterActionSummary, '');
    }

    lines.push('## Node Health Snapshot', '');
    for (const node of this.nodeList) {
      lines.push(`- **${node.label}**: ${match.nodeHealthSnapshot[node.key]}%`);
    }

    lines.push('', '## Analysts', '');
    for (const p of match.players) {
      lines.push(
        `- **${p.callsign}** (@${p.username}): +${p.xpEarned} XP, ${p.accuracy}% accuracy (${p.correctCount}/${p.attemptCount})`
      );
    }

    lines.push('', '## Wave Log', '');
    for (const w of match.waveLogs) {
      lines.push(
        `### Wave ${w.waveNumber}: ${w.title} [${w.isCorrect ? 'CONTAINED' : 'MISSED'}]`,
        `- **Vector / Target / Severity**: ${w.attackType} -> ${w.targetNode} (${w.severity})`,
        `- **Expected Playbook**: ${w.correctActionLabel}`,
        `- **Submitted Action**: ${w.selectedActionId || 'Timed out'}`,
        '',
        '```text',
        w.logPayload,
        '```',
        '',
        w.aiExplanation,
        ''
      );
      if (w.mitigationTip) {
        lines.push(`**Hardening note:** ${w.mitigationTip}`, '');
      }
    }

    this.triggerDownload(
      `cybershield-${match.matchCode.toLowerCase()}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  }

  private triggerDownload(filename: string, content: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
}
