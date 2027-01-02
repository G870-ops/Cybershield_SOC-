import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BackendConfigService } from '../../core/services/backend-config.service';
import { Tilt3dDirective } from '../../shared/directives/tilt-3d.directive';

type AlertSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
type AlertStatus = 'Open' | 'Investigating' | 'Resolved';

interface SocAlertItem {
  alertId: string;
  sourceIp: string;
  targetUser: string;
  targetAsset: string;
  attackType: string;
  mitreId: string;
  mitreTactic: string;
  severity: AlertSeverity;
  status: AlertStatus;
  assignedTo: string;
  summary: string;
  ipBlocked: boolean;
  occurredAt: string;
}

interface BlockedIpItem {
  ip: string;
  reason: string;
  blockedBy: string;
  blockedAt: string;
}

interface AuditLogItem {
  _id?: string;
  actorCallsign: string;
  actorUsername: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

interface ChartPoint {
  dateKey: string;
  label: string;
  count: number;
  criticalOrHigh: number;
}

interface SocDashboardPayload {
  alerts: SocAlertItem[];
  blockedIps: BlockedIpItem[];
  auditLogs: AuditLogItem[];
  analysts: string[];
  chartSeries: ChartPoint[];
  summaryCounts: {
    total: number;
    critical: number;
    high: number;
    open: number;
    investigating: number;
    resolved: number;
    blockedIps: number;
  };
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

@Component({
  selector: 'app-soc-console',
  imports: [DatePipe, FormsModule, RouterLink, Tilt3dDirective],
  template: `
    <div class="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Live SIEM &amp; Incident Triage
            </span>
            <span
              class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px]"
              [class]="liveFeedEnabled() ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-slate-700 bg-slate-800/70 text-slate-400'"
            >
              <span
                class="h-1.5 w-1.5 rounded-full"
                [class]="liveFeedEnabled() ? 'glow-dot-emerald animate-pulse bg-emerald-400' : 'bg-slate-500'"
              ></span>
              {{ liveFeedEnabled() ? 'LIVE FEED ON' : 'FEED PAUSED' }}
            </span>
          </div>
          <h1 class="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            SOC Operations <span class="glow-text-sky text-sky-400">Console</span>
          </h1>
          <p class="text-xs text-slate-400">
            All alerts, incident statuses, analyst assignments, IP blocks, and audit trails are persisted in MongoDB.
          </p>
        </div>

        <div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <button
            type="button"
            (click)="toggleLiveFeed()"
            class="rounded-md border px-3 py-2 text-center text-xs font-semibold transition"
            [class]="liveFeedEnabled() ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'"
          >
            {{ liveFeedEnabled() ? 'Pause Feed' : 'Resume Feed' }}
          </button>
          <button
            type="button"
            [disabled]="busy()"
            (click)="simulateIncomingAlert()"
            class="rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-center text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
          >
            + Ingest Alert
          </button>
          <button
            type="button"
            (click)="downloadPdfReport()"
            class="btn-glow-primary rounded-md px-3.5 py-2 text-center text-xs font-semibold"
          >
            Download PDF
          </button>
          <a
            routerLink="/lobby"
            class="rounded-md border border-slate-700 px-3 py-2 text-center text-xs font-medium text-slate-200 hover:border-slate-600"
          >
            Training Arena &rarr;
          </a>
        </div>
      </header>

      @if (error()) {
        <div
          role="alert"
          class="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
        >
          <span>{{ error() }}</span>
          <button type="button" (click)="error.set(null)" class="font-medium text-rose-300 hover:text-white">
            Dismiss
          </button>
        </div>
      }

      @if (notice()) {
        <div class="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          {{ notice() }}
        </div>
      }

      @if (dashboard(); as d) {
        <section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg p-3.5">
            <div class="text-[11px] text-slate-400">Total Alerts</div>
            <div class="mt-1 font-mono text-xl font-bold tabular-nums text-white">{{ d.summaryCounts.total }}</div>
          </div>
          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg border-rose-500/30 p-3.5">
            <div class="text-[11px] text-rose-300">Critical</div>
            <div class="mt-1 font-mono text-xl font-bold tabular-nums text-rose-400">{{ d.summaryCounts.critical }}</div>
          </div>
          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg border-amber-500/30 p-3.5">
            <div class="text-[11px] text-amber-300">High</div>
            <div class="mt-1 font-mono text-xl font-bold tabular-nums text-amber-300">{{ d.summaryCounts.high }}</div>
          </div>
          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg p-3.5">
            <div class="text-[11px] text-slate-400">Open</div>
            <div class="mt-1 font-mono text-xl font-bold tabular-nums text-sky-400">{{ d.summaryCounts.open }}</div>
          </div>
          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg p-3.5">
            <div class="text-[11px] text-slate-400">Resolved</div>
            <div class="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-400">{{ d.summaryCounts.resolved }}</div>
          </div>
          <div appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg p-3.5">
            <div class="text-[11px] text-slate-400">Blocked IPs</div>
            <div class="mt-1 font-mono text-xl font-bold tabular-nums text-rose-300">{{ d.summaryCounts.blockedIps }}</div>
          </div>
        </section>

        <section class="grid gap-5 lg:grid-cols-12">
          <div appTilt3d [tiltIntensity]="2" class="panel panel-3d min-w-0 rounded-xl p-5 lg:col-span-8">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-semibold text-white">7-Day Attack Volume</h2>
                <p class="text-xs text-slate-400">Persisted daily incidents vs. Critical/High escalations</p>
              </div>
              <div class="flex items-center gap-3 text-[11px]">
                <span class="inline-flex items-center gap-1.5 text-slate-300">
                  <span class="h-2.5 w-2.5 rounded-sm bg-sky-500"></span> Total
                </span>
                <span class="inline-flex items-center gap-1.5 text-slate-300">
                  <span class="h-2.5 w-2.5 rounded-sm bg-rose-500"></span> Critical/High
                </span>
              </div>
            </div>

            <div class="grid h-40 grid-cols-7 items-end gap-2 border-b border-slate-800 pb-2 pt-4">
              @for (point of d.chartSeries; track point.dateKey) {
                <div class="flex h-full flex-col items-center justify-end gap-1">
                  <span class="font-mono text-[10px] tabular-nums text-slate-300">{{ point.count }}</span>
                  <div class="flex w-full max-w-[34px] items-end justify-center gap-1" style="height: 96px;">
                    <div
                      class="w-3 rounded-t bg-sky-500/85 transition-all duration-300"
                      [style.height.%]="barHeightPct(point.count)"
                    ></div>
                    <div
                      class="w-3 rounded-t bg-rose-500/85 transition-all duration-300"
                      [style.height.%]="barHeightPct(point.criticalOrHigh)"
                    ></div>
                  </div>
                  <span class="text-[10px] text-slate-400">{{ point.label }}</span>
                </div>
              }
            </div>
          </div>

          <div appTilt3d [tiltIntensity]="2" class="panel panel-3d min-w-0 rounded-xl p-5 lg:col-span-4 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-semibold text-white">Firewall IP Blocklist</h2>
              <span class="font-mono text-xs text-rose-300">{{ d.blockedIps.length }} active</span>
            </div>
            @if (d.blockedIps.length === 0) {
              <p class="text-xs text-slate-400">No IPs blocked yet. Click Block IP on any alert.</p>
            } @else {
              <div class="max-h-44 space-y-2 overflow-y-auto pr-1">
                @for (item of d.blockedIps; track item.ip) {
                  <div class="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#090d16] px-3 py-2 text-xs">
                    <div class="min-w-0">
                      <div class="font-mono font-semibold text-rose-300">{{ item.ip }}</div>
                      <div class="truncate text-[11px] text-slate-400">{{ item.blockedBy }} &middot; {{ item.reason }}</div>
                    </div>
                    <button
                      type="button"
                      (click)="unblockIp(item.ip)"
                      class="shrink-0 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500 hover:text-white"
                    >
                      Unblock
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        </section>

        <section class="panel space-y-4 rounded-xl p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap gap-1.5">
              @for (sev of severityOptions; track sev) {
                <button
                  type="button"
                  (click)="setSeverityFilter(sev)"
                  class="rounded-md border px-2.5 py-1 text-xs font-medium transition"
                  [class]="selectedSeverity() === sev ? 'border-sky-400 bg-sky-500/15 text-sky-200' : 'border-slate-800 bg-[#090d16] text-slate-400 hover:text-white'"
                >
                  {{ sev }}
                </button>
              }
            </div>

            <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <select
                [ngModel]="selectedStatus()"
                (ngModelChange)="setStatusFilter($event)"
                class="h-9 rounded-md border border-slate-700 bg-[#090d16] px-2.5 text-xs text-white focus:border-sky-400 focus:outline-none"
              >
                <option value="All">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Investigating">Investigating</option>
                <option value="Resolved">Resolved</option>
              </select>

              <input
                type="search"
                [ngModel]="searchQuery()"
                (ngModelChange)="onSearchChange($event)"
                placeholder="Search IP, user, MITRE ID..."
                class="h-9 min-w-0 flex-1 rounded-md border border-slate-700 bg-[#090d16] px-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none sm:w-60"
              />
            </div>
          </div>

          <div class="space-y-3 md:hidden">
            @if (d.alerts.length === 0) {
              <div class="rounded-lg border border-slate-800 bg-[#090d16] p-6 text-center text-xs text-slate-400">
                No matching security alerts found.
              </div>
            } @else {
              @for (alert of d.alerts; track alert.alertId) {
                <article class="rounded-lg border border-slate-800 bg-[#090d16]/90 p-3.5 space-y-3">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="font-mono text-xs font-semibold text-sky-400">{{ alert.alertId }}</span>
                        <span
                          class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                          [class]="severityClass(alert.severity)"
                        >
                          {{ alert.severity }}
                        </span>
                      </div>
                      <div class="mt-0.5 text-[11px] text-slate-500">{{ alert.occurredAt | date: 'short' }}</div>
                    </div>
                    <span class="rounded border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                      {{ alert.mitreId }}
                    </span>
                  </div>

                  <p class="text-xs leading-relaxed text-slate-300">{{ alert.summary }}</p>

                  <div class="grid grid-cols-2 gap-2 rounded-md border border-slate-800/80 bg-[#0c1220] p-2.5 text-[11px]">
                    <div class="min-w-0">
                      <div class="text-slate-500">Source IP</div>
                      <div class="truncate font-mono text-white">{{ alert.sourceIp }}</div>
                    </div>
                    <div class="min-w-0">
                      <div class="text-slate-500">Target</div>
                      <div class="truncate font-mono text-slate-200">{{ alert.targetUser }} &middot; {{ alert.targetAsset }}</div>
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <select
                      [ngModel]="alert.status"
                      (ngModelChange)="changeStatus(alert, $event)"
                      class="h-9 w-full rounded border border-slate-700 bg-[#0c1220] px-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                    >
                      <option value="Open">Open</option>
                      <option value="Investigating">Investigating</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                    <select
                      [ngModel]="alert.assignedTo"
                      (ngModelChange)="assignAnalyst(alert, $event)"
                      class="h-9 w-full rounded border border-slate-700 bg-[#0c1220] px-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                    >
                      @for (analyst of d.analysts; track analyst) {
                        <option [value]="analyst">{{ analyst }}</option>
                      }
                    </select>
                  </div>

                  @if (alert.ipBlocked) {
                    <div class="w-full rounded border border-rose-500/40 bg-rose-500/15 py-2 text-center font-mono text-xs font-semibold text-rose-300">
                      IP Blocked on Firewall
                    </div>
                  } @else {
                    <button
                      type="button"
                      (click)="blockIp(alert)"
                      class="w-full rounded bg-rose-600 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
                    >
                      Block IP ({{ alert.sourceIp }})
                    </button>
                  }
                </article>
              }
            }
          </div>

          <div class="hidden overflow-x-auto rounded-lg border border-slate-800 md:block">
            <table class="min-w-[880px] w-full divide-y divide-slate-800 text-left text-xs">
              <thead class="bg-[#121927] text-slate-400">
                <tr>
                  <th class="px-3.5 py-2.5 font-medium">Alert / Time</th>
                  <th class="px-3.5 py-2.5 font-medium">Severity</th>
                  <th class="px-3.5 py-2.5 font-medium">MITRE ATT&amp;CK</th>
                  <th class="px-3.5 py-2.5 font-medium">Source IP &amp; Target</th>
                  <th class="px-3.5 py-2.5 font-medium">Status</th>
                  <th class="px-3.5 py-2.5 font-medium">Assigned Analyst</th>
                  <th class="px-3.5 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/80">
                @if (d.alerts.length === 0) {
                  <tr>
                    <td colspan="7" class="px-4 py-8 text-center text-xs text-slate-400">
                      No matching security alerts found.
                    </td>
                  </tr>
                } @else {
                  @for (alert of d.alerts; track alert.alertId) {
                    <tr class="hover:bg-slate-900/45">
                      <td class="px-3.5 py-3 align-top">
                        <div class="font-mono font-semibold text-sky-400">{{ alert.alertId }}</div>
                        <div class="mt-0.5 text-[11px] text-slate-500">{{ alert.occurredAt | date: 'short' }}</div>
                        <p class="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-300">{{ alert.summary }}</p>
                      </td>
                      <td class="px-3.5 py-3 align-top">
                        <span
                          class="inline-block rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                          [class]="severityClass(alert.severity)"
                        >
                          {{ alert.severity }}
                        </span>
                      </td>
                      <td class="px-3.5 py-3 align-top">
                        <div class="inline-block rounded border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                          {{ alert.mitreId }} &middot; {{ alert.attackType }}
                        </div>
                        <div class="mt-1 text-[11px] text-slate-400">{{ alert.mitreTactic }}</div>
                      </td>
                      <td class="px-3.5 py-3 align-top">
                        <div class="font-mono text-xs text-white">{{ alert.sourceIp }}</div>
                        <div class="mt-0.5 text-[11px] text-slate-400">
                          User: <span class="font-mono text-slate-200">{{ alert.targetUser }}</span>
                        </div>
                        <div class="text-[11px] text-slate-500">Asset: {{ alert.targetAsset }}</div>
                      </td>
                      <td class="px-3.5 py-3 align-top">
                        <select
                          [ngModel]="alert.status"
                          (ngModelChange)="changeStatus(alert, $event)"
                          class="h-8 rounded border border-slate-700 bg-[#090d16] px-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                        >
                          <option value="Open">Open</option>
                          <option value="Investigating">Investigating</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </td>
                      <td class="px-3.5 py-3 align-top">
                        <select
                          [ngModel]="alert.assignedTo"
                          (ngModelChange)="assignAnalyst(alert, $event)"
                          class="h-8 rounded border border-slate-700 bg-[#090d16] px-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                        >
                          @for (analyst of d.analysts; track analyst) {
                            <option [value]="analyst">{{ analyst }}</option>
                          }
                        </select>
                      </td>
                      <td class="px-3.5 py-3 text-right align-top">
                        @if (alert.ipBlocked) {
                          <span class="inline-block rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-rose-300">
                            IP Blocked
                          </span>
                        } @else {
                          <button
                            type="button"
                            (click)="blockIp(alert)"
                            class="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-rose-500"
                          >
                            Block IP
                          </button>
                        }
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel overflow-hidden rounded-xl">
          <div class="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <div>
              <h2 class="text-sm font-semibold text-white">Security Audit Log</h2>
              <p class="text-xs text-slate-400">Immutable record of status updates, assignments, and IP blocks</p>
            </div>
            <span class="font-mono text-xs text-slate-400">{{ d.auditLogs.length }} entries</span>
          </div>
          <div class="divide-y divide-slate-800/80 md:hidden">
            @for (log of d.auditLogs; track log._id || $index) {
              <div class="space-y-1 p-3.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium text-white">{{ log.actorCallsign }}</span>
                  <span class="font-mono text-[10px] text-slate-500">{{ log.createdAt | date: 'short' }}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono text-[11px] text-sky-300">{{ log.action }}</span>
                  <span class="font-mono text-[11px] text-slate-300">{{ log.target }}</span>
                </div>
                <p class="text-[11px] text-slate-400">{{ log.details }}</p>
              </div>
            }
          </div>
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-[640px] w-full divide-y divide-slate-800 text-left text-xs">
              <thead class="bg-[#121927] text-slate-400">
                <tr>
                  <th class="px-4 py-2.5 font-medium">Time</th>
                  <th class="px-4 py-2.5 font-medium">Analyst</th>
                  <th class="px-4 py-2.5 font-medium">Action</th>
                  <th class="px-4 py-2.5 font-medium">Target</th>
                  <th class="px-4 py-2.5 font-medium">Details</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (log of d.auditLogs; track log._id || $index) {
                  <tr class="hover:bg-slate-900/40">
                    <td class="px-4 py-2.5 font-mono text-[11px] text-slate-400">{{ log.createdAt | date: 'short' }}</td>
                    <td class="px-4 py-2.5 font-medium text-white">{{ log.actorCallsign }}</td>
                    <td class="px-4 py-2.5 font-mono text-[11px] text-sky-300">{{ log.action }}</td>
                    <td class="px-4 py-2.5 font-mono text-slate-200">{{ log.target }}</td>
                    <td class="px-4 py-2.5 text-slate-300">{{ log.details }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    </div>
  `,
})
export class SocConsoleComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly backend = inject(BackendConfigService);

  protected readonly dashboard = signal<SocDashboardPayload | null>(null);
  protected readonly selectedSeverity = signal<string>('All');
  protected readonly selectedStatus = signal<string>('All');
  protected readonly searchQuery = signal<string>('');
  protected readonly liveFeedEnabled = signal<boolean>(true);
  protected readonly busy = signal<boolean>(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly severityOptions = ['All', 'Critical', 'High', 'Medium', 'Low'];

  protected readonly maxChartCount = computed(() => {
    const series = this.dashboard()?.chartSeries || [];
    return Math.max(1, ...series.map((p) => p.count));
  });

  private liveTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    void this.loadDashboard();
    this.startLiveTimer();
  }

  ngOnDestroy(): void {
    this.stopLiveTimer();
  }

  barHeightPct(val: number): number {
    if (!val) return 4;
    return Math.max(12, Math.round((val / this.maxChartCount()) * 100));
  }

  severityClass(sev: AlertSeverity): string {
    switch (sev) {
      case 'Critical':
        return 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
      case 'High':
        return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
      case 'Medium':
        return 'bg-sky-500/20 text-sky-300 border border-sky-500/40';
      default:
        return 'bg-slate-800 text-slate-300 border border-slate-700';
    }
  }

  async loadDashboard(): Promise<void> {
    try {
      const params = new URLSearchParams();
      if (this.selectedSeverity() !== 'All') params.set('severity', this.selectedSeverity());
      if (this.selectedStatus() !== 'All') params.set('status', this.selectedStatus());
      if (this.searchQuery().trim()) params.set('q', this.searchQuery().trim());

      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await firstValueFrom(
        this.http.get<ApiEnvelope<SocDashboardPayload>>(`${this.backend.apiBaseUrl()}/soc/dashboard${qs}`)
      );
      this.dashboard.set(res.data);
    } catch {
      this.error.set('Unable to load SOC telemetry from server.');
    }
  }

  setSeverityFilter(sev: string): void {
    this.selectedSeverity.set(sev);
    void this.loadDashboard();
  }

  setStatusFilter(status: string): void {
    this.selectedStatus.set(status);
    void this.loadDashboard();
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    void this.loadDashboard();
  }

  toggleLiveFeed(): void {
    const next = !this.liveFeedEnabled();
    this.liveFeedEnabled.set(next);
    if (next) {
      this.startLiveTimer();
    } else {
      this.stopLiveTimer();
    }
  }

  async simulateIncomingAlert(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<ApiEnvelope<{ alert: SocAlertItem }>>(
          `${this.backend.apiBaseUrl()}/soc/alerts/ingest`,
          {}
        )
      );
      this.notice.set(`Ingested ${res.data.alert.alertId} (${res.data.alert.severity} · ${res.data.alert.mitreId}).`);
      await this.loadDashboard();
    } catch {
      this.error.set('Failed to ingest incoming alert.');
    } finally {
      this.busy.set(false);
    }
  }

  async changeStatus(alert: SocAlertItem, status: AlertStatus): Promise<void> {
    try {
      await firstValueFrom(
        this.http.patch(`${this.backend.apiBaseUrl()}/soc/alerts/${alert.alertId}/status`, { status })
      );
      this.notice.set(`${alert.alertId} marked ${status}.`);
      await this.loadDashboard();
    } catch {
      this.error.set('Failed to update incident status.');
    }
  }

  async assignAnalyst(alert: SocAlertItem, assignedTo: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.patch(`${this.backend.apiBaseUrl()}/soc/alerts/${alert.alertId}/assign`, { assignedTo })
      );
      this.notice.set(`${alert.alertId} assigned to ${assignedTo}.`);
      await this.loadDashboard();
    } catch {
      this.error.set('Failed to assign analyst.');
    }
  }

  async blockIp(alert: SocAlertItem): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.backend.apiBaseUrl()}/soc/block-ip`, {
          ip: alert.sourceIp,
          alertId: alert.alertId,
          reason: `${alert.attackType} (${alert.mitreId}) on ${alert.targetAsset}`,
        })
      );
      this.notice.set(`Blocked IP ${alert.sourceIp} on perimeter firewall.`);
      await this.loadDashboard();
    } catch {
      this.error.set('Failed to block attacker IP.');
    }
  }

  async unblockIp(ip: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.delete(`${this.backend.apiBaseUrl()}/soc/block-ip/${encodeURIComponent(ip)}`)
      );
      this.notice.set(`Unblocked IP ${ip}.`);
      await this.loadDashboard();
    } catch {
      this.error.set('Failed to unblock IP.');
    }
  }

  downloadPdfReport(): void {
    const d = this.dashboard();
    if (!d || typeof window === 'undefined') return;

    const rows = d.alerts
      .slice(0, 30)
      .map(
        (a) =>
          `<tr>
            <td>${this.escape(a.alertId)}</td>
            <td>${this.escape(a.severity)}</td>
            <td>${this.escape(a.mitreId)} (${this.escape(a.attackType)})</td>
            <td>${this.escape(a.sourceIp)}</td>
            <td>${this.escape(a.targetUser)}</td>
            <td>${this.escape(a.status)}</td>
            <td>${this.escape(a.assignedTo)}</td>
            <td>${a.ipBlocked ? 'Blocked' : 'Active'}</td>
          </tr>`
      )
      .join('');

    const reportHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>CyberShield SOC — Executive Security Report</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; }
    h1 { margin: 0 0 4px 0; font-size: 22px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 18px; }
    .grid { display: flex; gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 14px; flex: 1; }
    .label { font-size: 11px; color: #64748b; }
    .val { font-size: 18px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>CyberShield SOC — Executive Security Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()}</div>
  <div class="grid">
    <div class="card"><div class="label">Total Alerts</div><div class="val">${d.summaryCounts.total}</div></div>
    <div class="card"><div class="label">Critical / High</div><div class="val">${d.summaryCounts.critical} / ${d.summaryCounts.high}</div></div>
    <div class="card"><div class="label">Open / Resolved</div><div class="val">${d.summaryCounts.open} / ${d.summaryCounts.resolved}</div></div>
    <div class="card"><div class="label">Blocked IPs</div><div class="val">${d.summaryCounts.blockedIps}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Alert ID</th>
        <th>Severity</th>
        <th>MITRE ATT&amp;CK</th>
        <th>Source IP</th>
        <th>Target User</th>
        <th>Status</th>
        <th>Assigned To</th>
        <th>Firewall</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const popup = window.open('', '_blank', 'width=960,height=720');
    if (popup) {
      popup.document.open();
      popup.document.write(reportHtml);
      popup.document.close();
    }
  }

  private escape(value: string): string {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private startLiveTimer(): void {
    this.stopLiveTimer();
    this.liveTimer = setInterval(() => {
      if (this.liveFeedEnabled() && !this.busy()) {
        void this.simulateIncomingAlert();
      }
    }, 15000);
  }

  private stopLiveTimer(): void {
    if (this.liveTimer) {
      clearInterval(this.liveTimer);
      this.liveTimer = null;
    }
  }
}
