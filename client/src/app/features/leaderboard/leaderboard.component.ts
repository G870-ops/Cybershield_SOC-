import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatchRecord } from '../../core/models/game.model';
import { LeaderboardEntry } from '../../core/models/leaderboard.model';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

type SortMetric = 'xp' | 'accuracy' | 'wins' | 'streak';

@Component({
  selector: 'app-leaderboard',
  imports: [RouterLink, DatePipe],
  template: `
    <div class="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white">Leaderboard</h1>
          <p class="text-xs text-slate-400">
            Global analyst standings and personal shift archive.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          @if (auth.isAuthenticated()) {
            <button
              type="button"
              (click)="switchTab('global')"
              class="rounded-md px-3 py-1.5 text-xs font-medium transition"
              [class]="activeTab() === 'global' ? 'bg-slate-800 text-white' : 'border border-slate-800 text-slate-400 hover:text-white'"
            >
              Global Standings
            </button>
            <button
              type="button"
              (click)="switchTab('history')"
              class="rounded-md px-3 py-1.5 text-xs font-medium transition"
              [class]="activeTab() === 'history' ? 'bg-slate-800 text-white' : 'border border-slate-800 text-slate-400 hover:text-white'"
            >
              My Sessions
            </button>
          }
          <a
            [routerLink]="auth.isAuthenticated() ? '/lobby' : '/'"
            class="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600"
          >
            {{ auth.isAuthenticated() ? 'Workspace' : 'Sign In' }}
          </a>
        </div>
      </header>

      @if (activeTab() === 'global') {
        @if (currentUserRank(); as rank) {
          <div class="panel flex items-center justify-between rounded-lg px-4 py-2.5 text-xs">
            <span class="text-slate-300">
              Your standing: <strong class="font-mono text-sky-400">#{{ rank }}</strong>
            </span>
            <span class="font-mono tabular-nums text-emerald-400">{{ auth.user()?.xp }} XP</span>
          </div>
        }

        <div class="panel flex flex-wrap items-center justify-between gap-3 rounded-lg p-3">
          <input
            type="search"
            [value]="searchTerm()"
            (input)="onSearch($event)"
            placeholder="Filter by callsign or username..."
            class="h-8 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none sm:w-64"
          />

          <div class="flex items-center gap-2 text-xs">
            <label for="sort-metric" class="text-slate-400">Sort by</label>
            <select
              id="sort-metric"
              [value]="sortBy()"
              (change)="onSortChange($event)"
              class="h-8 rounded-md border border-slate-700 bg-[#090d16] px-2.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              <option value="xp">Total XP</option>
              <option value="accuracy">Best Accuracy</option>
              <option value="wins">Shifts Won</option>
              <option value="streak">Best Streak</option>
            </select>
          </div>
        </div>

        <section class="panel overflow-hidden rounded-lg">
          @if (loading()) {
            <div class="p-8 text-center font-mono text-xs text-slate-400">Loading rankings...</div>
          } @else if (visibleEntries().length === 0) {
            <div class="p-8 text-center text-xs text-slate-400">
              No matching analyst records found.
            </div>
          } @else {
            <div class="divide-y divide-slate-800/80 md:hidden">
              @for (row of visibleEntries(); track row.id) {
                <div
                  class="space-y-2 p-3.5 text-xs"
                  [class]="row.id === auth.user()?.id ? 'bg-sky-500/10' : ''"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-2">
                      <span class="font-mono font-bold text-slate-300">#{{ row.rank }}</span>
                      <div class="min-w-0">
                        <div class="truncate font-semibold text-white">{{ row.callsign }}</div>
                        <div class="truncate text-[11px] text-slate-400">&#64;{{ row.username }} &middot; Lvl {{ row.level }}</div>
                      </div>
                    </div>
                    <span class="shrink-0 font-mono font-semibold text-emerald-400">{{ row.xp }} XP</span>
                  </div>
                  <div class="grid grid-cols-3 gap-2 rounded bg-[#090d16] p-2 text-center font-mono text-[11px]">
                    <div><span class="text-slate-500">Wins:</span> {{ row.missionsWon }}/{{ row.missionsPlayed }}</div>
                    <div><span class="text-slate-500">Acc:</span> {{ row.bestAccuracy }}%</div>
                    <div class="text-amber-300">{{ row.bestStreak }}x</div>
                  </div>
                </div>
              }
            </div>
            <div class="hidden overflow-x-auto md:block">
              <table class="min-w-full divide-y divide-slate-800 text-left text-xs">
                <thead class="bg-[#121927] text-slate-400">
                  <tr>
                    <th class="px-4 py-2.5 font-medium">Rank</th>
                    <th class="px-4 py-2.5 font-medium">Analyst</th>
                    <th class="px-4 py-2.5 font-medium">Level &amp; Title</th>
                    <th class="px-4 py-2.5 font-medium">XP</th>
                    <th class="px-4 py-2.5 font-medium">Wins / Shifts</th>
                    <th class="px-4 py-2.5 font-medium">Accuracy</th>
                    <th class="px-4 py-2.5 font-medium">Streak</th>
                    <th class="px-4 py-2.5 font-medium">Badges</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (row of visibleEntries(); track row.id) {
                    <tr
                      class="hover:bg-slate-900/40"
                      [class]="row.id === auth.user()?.id ? 'bg-sky-500/10' : ''"
                    >
                      <td class="px-4 py-2.5 font-mono font-semibold tabular-nums text-slate-300">
                        #{{ row.rank }}
                      </td>
                      <td class="px-4 py-2.5">
                        <div class="font-semibold text-white">{{ row.callsign }}</div>
                        <div class="text-[11px] text-slate-400">&#64;{{ row.username }}</div>
                      </td>
                      <td class="px-4 py-2.5">
                        <span class="font-mono text-sky-400">Lvl {{ row.level }}</span>
                        <span class="ml-1.5 text-slate-300">{{ row.rankTitle }}</span>
                      </td>
                      <td class="px-4 py-2.5 font-mono font-semibold tabular-nums text-emerald-400">{{ row.xp }}</td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-300">
                        {{ row.missionsWon }} / {{ row.missionsPlayed }}
                      </td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-200">{{ row.bestAccuracy }}%</td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-amber-300">{{ row.bestStreak }}x</td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-400">{{ row.badgesCount }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      } @else {
        <section class="panel overflow-hidden rounded-lg">
          <div class="flex items-center justify-between border-b border-slate-800 px-5 py-3">
            <h2 class="text-sm font-semibold text-white">Session History</h2>
            <span class="font-mono text-xs tabular-nums text-slate-400">
              {{ historyTotal() }} total
            </span>
          </div>
          @if (historyLoading()) {
            <p class="p-6 font-mono text-xs text-slate-400">Loading session history...</p>
          } @else if (history().length === 0) {
            <p class="p-6 text-xs text-slate-400">No completed sessions recorded yet.</p>
          } @else {
            <div class="divide-y divide-slate-800/80 md:hidden">
              @for (item of history(); track item.id || item.matchCode) {
                <div class="flex items-center justify-between gap-3 p-3.5 text-xs">
                  <div class="min-w-0 space-y-0.5">
                    <div class="flex items-center gap-2">
                      <span class="font-mono font-semibold text-white">{{ item.matchCode }}</span>
                      <span
                        class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                        [class]="item.outcome === 'victory' ? 'bg-emerald-500/15 text-emerald-300' : item.outcome === 'breached' ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-800 text-slate-300'"
                      >
                        {{ item.outcome }}
                      </span>
                    </div>
                    <div class="text-[11px] capitalize text-slate-400">
                      {{ item.mode }} &middot; {{ item.wavesCleared }}/{{ item.totalWaves }} waves &middot; {{ item.finalIntegrity }}%
                    </div>
                  </div>
                  <a
                    [routerLink]="['/debrief', item.id || item.matchCode]"
                    class="shrink-0 rounded border border-slate-700 px-2.5 py-1 font-medium text-sky-400 hover:border-sky-400"
                  >
                    Open
                  </a>
                </div>
              }
            </div>
            <div class="hidden overflow-x-auto md:block">
              <table class="w-full text-left text-xs">
                <thead class="border-b border-slate-800 bg-[#121927] text-slate-400">
                  <tr>
                    <th class="px-4 py-2.5 font-medium">Code</th>
                    <th class="px-4 py-2.5 font-medium">Mode</th>
                    <th class="px-4 py-2.5 font-medium">Outcome</th>
                    <th class="px-4 py-2.5 font-medium">Waves</th>
                    <th class="px-4 py-2.5 font-medium">Integrity</th>
                    <th class="px-4 py-2.5 font-medium">Date</th>
                    <th class="px-4 py-2.5 text-right font-medium">Report</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/80">
                  @for (item of history(); track item.id || item.matchCode) {
                    <tr class="hover:bg-slate-900/40">
                      <td class="px-4 py-2.5 font-mono text-white">{{ item.matchCode }}</td>
                      <td class="px-4 py-2.5 capitalize text-slate-400">{{ item.mode }} &middot; {{ item.difficulty }}</td>
                      <td class="px-4 py-2.5">
                        <span
                          class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                          [class]="item.outcome === 'victory' ? 'bg-emerald-500/15 text-emerald-300' : item.outcome === 'breached' ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-800 text-slate-300'"
                        >
                          {{ item.outcome }}
                        </span>
                      </td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-300">
                        {{ item.wavesCleared }}/{{ item.totalWaves }}
                      </td>
                      <td class="px-4 py-2.5 font-mono tabular-nums text-slate-300">{{ item.finalIntegrity }}%</td>
                      <td class="px-4 py-2.5 text-slate-500">{{ item.completedAt | date: 'short' }}</td>
                      <td class="px-4 py-2.5 text-right">
                        <a
                          [routerLink]="['/debrief', item.id || item.matchCode]"
                          class="font-medium text-sky-400 hover:underline"
                        >
                          Open
                        </a>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            @if (historyTotalPages() > 1) {
              <div class="flex items-center justify-between border-t border-slate-800 px-4 py-2.5 text-xs">
                <span class="font-mono text-slate-400">
                  Page {{ historyPage() }} of {{ historyTotalPages() }}
                </span>
                <div class="flex gap-2">
                  <button
                    type="button"
                    [disabled]="historyPage() <= 1 || historyLoading()"
                    (click)="loadHistoryPage(historyPage() - 1)"
                    class="rounded border border-slate-700 px-2.5 py-1 text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    [disabled]="historyPage() >= historyTotalPages() || historyLoading()"
                    (click)="loadHistoryPage(historyPage() + 1)"
                    class="rounded border border-slate-700 px-2.5 py-1 text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            }
          }
        </section>
      }
    </div>
  `,
})
export class LeaderboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly activeTab = signal<'global' | 'history'>('global');
  protected readonly loading = signal<boolean>(true);
  protected readonly historyLoading = signal<boolean>(false);
  protected readonly entries = signal<LeaderboardEntry[]>([]);
  protected readonly currentUserRank = signal<number | null>(null);
  protected readonly searchTerm = signal<string>('');
  protected readonly sortBy = signal<SortMetric>('xp');

  protected readonly history = signal<MatchRecord[]>([]);
  protected readonly historyPage = signal<number>(1);
  protected readonly historyTotalPages = signal<number>(1);
  protected readonly historyTotal = signal<number>(0);

  protected readonly visibleEntries = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const metric = this.sortBy();

    const filtered = this.entries().filter((e) => {
      if (!query) return true;
      return (
        e.callsign.toLowerCase().includes(query) ||
        e.username.toLowerCase().includes(query) ||
        e.rankTitle.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (metric) {
        case 'accuracy':
          return b.bestAccuracy - a.bestAccuracy || b.xp - a.xp;
        case 'wins':
          return b.missionsWon - a.missionsWon || b.xp - a.xp;
        case 'streak':
          return b.bestStreak - a.bestStreak || b.xp - a.xp;
        default:
          return b.xp - a.xp || b.bestAccuracy - a.bestAccuracy;
      }
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      const data = await this.api.getLeaderboard(100);
      this.entries.set(data.entries);
      this.currentUserRank.set(data.currentUserRank);
    } catch {
      this.entries.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  onSearch(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchTerm.set(target.value || '');
  }

  onSortChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.sortBy.set((target.value as SortMetric) || 'xp');
  }

  async switchTab(tab: 'global' | 'history'): Promise<void> {
    this.activeTab.set(tab);
    if (tab === 'history' && this.history().length === 0 && this.auth.isAuthenticated()) {
      await this.loadHistoryPage(1);
    }
  }

  async loadHistoryPage(page: number): Promise<void> {
    this.historyLoading.set(true);
    try {
      const res = await this.api.getMatchHistory(page, 10);
      this.history.set(res.items);
      this.historyPage.set(res.pagination.page);
      this.historyTotalPages.set(res.pagination.totalPages);
      this.historyTotal.set(res.pagination.total);
    } catch {
      this.history.set([]);
    } finally {
      this.historyLoading.set(false);
    }
  }
}
