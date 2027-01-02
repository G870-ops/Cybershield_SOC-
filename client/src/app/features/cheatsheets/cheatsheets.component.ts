import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CheatsheetEntry, SocNodeMeta } from '../../core/models/cheatsheet.model';
import { AttackType } from '../../core/models/game.model';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Tilt3dDirective } from '../../shared/directives/tilt-3d.directive';

@Component({
  selector: 'app-cheatsheets',
  imports: [RouterLink, Tilt3dDirective],
  template: `
    <div class="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white">SOC Defense Field Manual</h1>
          <p class="text-xs text-slate-400">
            Indicators of compromise, containment rules, and infrastructure reference (available offline).
          </p>
        </div>

        <a
          [routerLink]="auth.isAuthenticated() ? '/lobby' : '/'"
          class="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600"
        >
          {{ auth.isAuthenticated() ? 'Back to Workspace' : 'Sign In' }}
        </a>
      </header>

      <div class="panel flex flex-wrap items-center justify-between gap-3 rounded-lg p-3.5">
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            (click)="selectedCategory.set('ALL')"
            class="rounded-md px-3 py-1 text-xs font-medium transition"
            [class]="selectedCategory() === 'ALL' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'"
          >
            All
          </button>
          @for (cat of categories; track cat) {
            <button
              type="button"
              (click)="selectedCategory.set(cat)"
              class="rounded-md px-3 py-1 text-xs font-medium transition"
              [class]="selectedCategory() === cat ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'"
            >
              {{ cat }}
            </button>
          }
        </div>

        <input
          type="search"
          [value]="searchTerm()"
          (input)="onSearch($event)"
          placeholder="Filter by IOC, header, mitigation..."
          class="h-9 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none sm:h-8 sm:w-64"
        />
      </div>

      @if (loading()) {
        <div class="panel rounded-lg p-8 text-center font-mono text-xs text-slate-400">
          Loading field manual...
        </div>
      } @else {
        <div class="grid gap-4 lg:grid-cols-2">
          @for (sheet of filteredSheets(); track sheet.attackType) {
            <article appTilt3d [tiltIntensity]="4" class="panel panel-3d rounded-lg p-5 space-y-3.5">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="rounded border border-slate-700 bg-[#090d16] px-2 py-0.5 font-mono text-xs font-semibold text-sky-400">
                      {{ sheet.attackType }}
                    </span>
                    <span class="font-mono text-[11px] text-slate-500">{{ sheet.severityRange }}</span>
                  </div>
                  <h2 class="mt-2 text-base font-semibold text-white">{{ sheet.tagline }}</h2>
                </div>
                <div class="flex flex-wrap gap-1">
                  @for (target of sheet.primaryTargets; track target) {
                    <span class="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {{ target }}
                    </span>
                  }
                </div>
              </div>

              <p class="text-xs leading-relaxed text-slate-300">{{ sheet.howItWorks }}</p>

              <div class="space-y-1">
                <h3 class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Key Indicators
                </h3>
                <ul class="space-y-1">
                  @for (ioc of sheet.keyIndicators; track ioc) {
                    <li class="flex items-start gap-2 text-xs text-slate-300">
                      <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400"></span>
                      <span>{{ ioc }}</span>
                    </li>
                  }
                </ul>
              </div>

              <div class="space-y-1">
                <h3 class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Mitigations
                </h3>
                <ul class="space-y-1">
                  @for (mit of sheet.primaryMitigations; track mit) {
                    <li class="flex items-start gap-2 text-xs text-slate-300">
                      <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400"></span>
                      <span>{{ mit }}</span>
                    </li>
                  }
                </ul>
              </div>

              <div class="rounded-md border border-slate-800 bg-[#090d16] px-3 py-2 text-xs text-slate-200">
                <strong class="text-sky-400">Rule of thumb:</strong> {{ sheet.quickRule }}
              </div>
            </article>
          }
        </div>

        <div class="grid gap-4 lg:grid-cols-2">
          <section class="panel rounded-lg p-5 space-y-3">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Infrastructure Nodes
            </h2>
            <div class="grid gap-2.5 sm:grid-cols-2">
              @for (node of socNodes(); track node.id) {
                <div class="rounded-md border border-slate-800 bg-[#090d16] p-3">
                  <div class="font-mono text-[11px] font-semibold text-sky-400">{{ node.shortName }}</div>
                  <div class="text-sm font-semibold text-white">{{ node.name }}</div>
                  <p class="mt-0.5 text-xs text-slate-400">{{ node.role }}</p>
                </div>
              }
            </div>
          </section>

          <section class="panel rounded-lg p-5 space-y-3">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Rank Progression
            </h2>
            <div class="divide-y divide-slate-800 rounded-md border border-slate-800 bg-[#090d16]">
              @for (rank of ranks(); track rank; let idx = $index) {
                <div class="flex items-center justify-between px-3.5 py-2 text-xs">
                  <span class="font-medium text-white">{{ rank }}</span>
                  <span class="font-mono text-slate-400">Tier {{ idx + 1 }}</span>
                </div>
              }
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class CheatsheetsComponent implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly loading = signal<boolean>(true);
  protected readonly sheets = signal<CheatsheetEntry[]>([]);
  protected readonly socNodes = signal<SocNodeMeta[]>([]);
  protected readonly ranks = signal<string[]>([]);
  protected readonly selectedCategory = signal<AttackType | 'ALL'>('ALL');
  protected readonly searchTerm = signal<string>('');

  protected readonly categories: AttackType[] = ['Phishing', 'SQLi', 'XSS', 'DDoS', 'BruteForce'];

  protected readonly filteredSheets = computed(() => {
    const cat = this.selectedCategory();
    const q = this.searchTerm().trim().toLowerCase();

    return this.sheets().filter((item) => {
      if (cat !== 'ALL' && item.attackType !== cat) {
        return false;
      }
      if (!q) {
        return true;
      }
      const haystack = [
        item.attackType,
        item.tagline,
        item.howItWorks,
        item.quickRule,
        ...item.keyIndicators,
        ...item.primaryMitigations,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      const bundle = await this.api.getCheatsheets();
      this.sheets.set(bundle.cheatsheets);
      this.socNodes.set(bundle.socNodes);
      this.ranks.set(bundle.ranks);
    } finally {
      this.loading.set(false);
    }
  }

  onSearch(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchTerm.set(target.value || '');
  }
}
