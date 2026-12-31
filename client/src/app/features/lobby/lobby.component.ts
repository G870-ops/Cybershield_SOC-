import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AvatarCode } from '../../core/models/auth.model';
import {
  AttackType,
  DifficultyLevel,
  GameMode,
  MatchRecord,
  OpenSquadLobby,
} from '../../core/models/game.model';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { GameStateService } from '../../core/services/game-state.service';
import { SocketService } from '../../core/services/socket.service';
import { Tilt3dDirective } from '../../shared/directives/tilt-3d.directive';

@Component({
  selector: 'app-lobby',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, Tilt3dDirective],
  template: `
    <div class="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      @if (gameState.error()) {
        <div
          role="alert"
          class="flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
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

      <div class="grid gap-5 sm:gap-6 lg:grid-cols-12">
        <aside class="min-w-0 space-y-5 lg:col-span-4">
          @if (auth.user(); as user) {
            <div appTilt3d [tiltIntensity]="4" class="panel panel-3d rounded-lg p-5 space-y-4">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="font-mono text-[11px] text-slate-500">{{ user.avatarCode }}</div>
                  <h2 class="text-lg font-semibold text-white">{{ user.callsign }}</h2>
                  <p class="text-xs text-slate-400">&#64;{{ user.username }} &middot; {{ user.rankTitle }}</p>
                </div>
                <span class="rounded border border-slate-700 bg-[#090d16] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-sky-400">
                  Lvl {{ user.level }}
                </span>
              </div>

              <div>
                <div class="mb-1.5 flex justify-between text-xs">
                  <span class="text-slate-400">Rank progress</span>
                  <span class="font-mono tabular-nums text-slate-200">{{ user.xp }} / {{ nextLevelXp() }} XP</span>
                </div>
                <div class="h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    class="glow-bar-sky h-full rounded-full bg-sky-400 transition-all"
                    [style.width.%]="levelProgressPct()"
                  ></div>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <div class="rounded-md border border-slate-800 bg-[#090d16] p-3">
                  <div class="text-[11px] text-slate-400">Shifts won</div>
                  <div class="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
                    {{ user.stats.missionsWon }} / {{ user.stats.missionsPlayed }}
                  </div>
                </div>
                <div class="rounded-md border border-slate-800 bg-[#090d16] p-3">
                  <div class="text-[11px] text-slate-400">Best accuracy</div>
                  <div class="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-400">
                    {{ user.stats.bestAccuracy }}%
                  </div>
                </div>
                <div class="rounded-md border border-slate-800 bg-[#090d16] p-3">
                  <div class="text-[11px] text-slate-400">Contained</div>
                  <div class="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
                    {{ user.stats.totalThreatsNeutralized }}
                  </div>
                </div>
                <div class="rounded-md border border-slate-800 bg-[#090d16] p-3">
                  <div class="text-[11px] text-slate-400">Best streak</div>
                  <div class="mt-0.5 font-mono text-base font-semibold tabular-nums text-amber-300">
                    {{ user.stats.bestStreak }}x
                  </div>
                </div>
              </div>

              <button
                type="button"
                (click)="toggleProfileEdit()"
                class="w-full rounded-md border border-slate-800 bg-[#090d16] py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                {{ editingProfile() ? 'Close settings' : 'Edit callsign & badge' }}
              </button>

                @if (editingProfile()) {
                <div class="space-y-4 border-t border-slate-800 pt-3">
                  <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" class="space-y-3">
                    <div>
                      <label for="edit-callsign" class="mb-1 block text-xs text-slate-400">Callsign</label>
                      <input
                        id="edit-callsign"
                        type="text"
                        formControlName="callsign"
                        class="h-9 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="edit-avatar" class="mb-1 block text-xs text-slate-400">Role Badge</label>
                      <select
                        id="edit-avatar"
                        formControlName="avatarCode"
                        class="h-9 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                      >
                        @for (code of avatarCodes; track code) {
                          <option [value]="code">{{ code }}</option>
                        }
                      </select>
                    </div>
                    <button
                      type="submit"
                      [disabled]="profileForm.invalid || auth.loading()"
                      class="h-9 w-full rounded-md bg-sky-500 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      Save profile
                    </button>
                  </form>

                  <form [formGroup]="passwordForm" (ngSubmit)="savePassword()" class="space-y-2.5 border-t border-slate-800 pt-3">
                    <div class="text-xs font-medium text-slate-300">Change Password</div>
                    @if (passwordNotice()) {
                      <p class="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                        {{ passwordNotice() }}
                      </p>
                    }
                    @if (auth.error()) {
                      <p class="rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                        {{ auth.error() }}
                      </p>
                    }
                    <input
                      type="password"
                      formControlName="currentPassword"
                      placeholder="Current password"
                      class="h-9 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                    <input
                      type="password"
                      formControlName="newPassword"
                      placeholder="New password (8+ chars)"
                      class="h-9 w-full rounded-md border border-slate-700 bg-[#090d16] px-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      [disabled]="passwordForm.invalid || auth.loading()"
                      class="h-8 w-full rounded-md border border-slate-700 bg-slate-800 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      Update password
                    </button>
                  </form>
                </div>
              }
            </div>

            <div class="panel rounded-lg p-5">
              <div class="mb-3 flex items-center justify-between">
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Vector Coverage
                </h3>
                <span class="font-mono text-[11px] text-slate-500">Contained / Seen</span>
              </div>
              <div class="space-y-2.5">
                @for (vec of vectorStats(); track vec.type) {
                  <div>
                    <div class="mb-1 flex justify-between text-xs">
                      <span class="font-medium text-slate-300">{{ vec.type }}</span>
                      <span class="font-mono tabular-nums text-slate-400">
                        {{ vec.neutralized }} / {{ vec.encountered }} ({{ vec.pct }}%)
                      </span>
                    </div>
                    <div class="h-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        class="h-full rounded-full bg-emerald-500 transition-all"
                        [style.width.%]="vec.pct"
                      ></div>
                    </div>
                  </div>
                }
              </div>
            </div>

            <div class="panel rounded-lg p-5">
              <div class="mb-3 flex items-center justify-between">
                <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Badges
                </h3>
                <span class="font-mono text-xs tabular-nums text-slate-400">{{ user.badges.length }} / 10</span>
              </div>
              @if (user.badges.length === 0) {
                <p class="text-xs text-slate-500">
                  Complete a shift to earn your first commendation badge.
                </p>
              } @else {
                <div class="space-y-2">
                  @for (badge of user.badges; track badge.badgeId) {
                    <div class="flex items-start justify-between gap-2 rounded-md border border-slate-800 bg-[#090d16] p-2.5">
                      <div>
                        <div class="text-xs font-medium text-white">{{ badge.name }}</div>
                        <div class="text-[11px] text-slate-400">{{ badge.description }}</div>
                      </div>
                      <span
                        class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                        [class]="badgeTierClass(badge.tier)"
                      >
                        {{ badge.tier }}
                      </span>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </aside>

        <main class="space-y-5 lg:col-span-8">
          @if (gameState.room(); as room) {
            @if (room.status === 'lobby') {
              <section class="panel rounded-lg p-6 space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div class="text-xs font-medium text-amber-300">Squad Staging Room</div>
                  <h2 class="mt-0.5 text-xl font-bold text-white">
                    Code <span class="ml-1 font-mono tracking-wider text-sky-400">{{ room.matchCode }}</span>
                  </h2>
                  <p class="mt-0.5 text-xs text-slate-400">
                    {{ room.difficulty }} &middot; {{ room.focusVector || 'Mixed vectors' }} &middot; {{ room.totalWaves }} waves &middot; 1.25x co-op XP
                  </p>
                </div>

                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    (click)="copyRoomCode(room.matchCode)"
                    class="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    {{ copiedCode() ? 'Copied' : 'Copy Code' }}
                  </button>
                  <button
                    type="button"
                    (click)="gameState.leaveLobby()"
                    class="rounded-md border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    Leave
                  </button>
                </div>
              </div>

              <div>
                <h3 class="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Roster ({{ room.players.length }} / {{ room.maxPlayers }})
                </h3>
                <div class="grid gap-2.5 sm:grid-cols-2">
                  @for (player of room.players; track player.userId) {
                    <div class="flex items-center justify-between rounded-md border border-slate-800 bg-[#090d16] p-3">
                      <div>
                        <div class="flex items-center gap-2">
                          <span class="text-sm font-semibold text-white">{{ player.callsign }}</span>
                          @if (player.userId === room.hostUserId) {
                            <span class="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">HOST</span>
                          }
                        </div>
                        <div class="text-xs text-slate-400">Lvl {{ player.level }} &middot; {{ player.rankTitle }}</div>
                      </div>
                      <span
                        class="rounded px-2 py-0.5 font-mono text-[11px] font-medium"
                        [class]="player.ready ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'"
                      >
                        {{ player.ready ? 'READY' : 'STANDBY' }}
                      </span>
                    </div>
                  }
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                @if (!gameState.isHost()) {
                  <button
                    type="button"
                    (click)="toggleSelfReady()"
                    class="rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    {{ selfReady() ? 'Set Standby' : 'Mark Ready' }}
                  </button>
                  <p class="text-xs text-slate-400">Waiting for host to start the shift...</p>
                } @else {
                  <button
                    type="button"
                    [disabled]="gameState.busy()"
                    (click)="gameState.startMatch()"
                    class="rounded-md bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                  >
                    {{ gameState.busy() ? 'Starting...' : 'Start Squad Shift' }}
                  </button>
                }
              </div>
            </section>
            } @else {
              <section class="panel rounded-lg p-6 flex flex-wrap items-center justify-between gap-4 border-emerald-500/40">
                <div>
                  <div class="text-xs font-medium text-emerald-400">Shift In Progress</div>
                  <h2 class="mt-0.5 text-lg font-semibold text-white">
                    Room <span class="font-mono text-sky-400">{{ room.matchCode }}</span>
                    &middot; Wave {{ room.currentWaveIndex }} / {{ room.totalWaves }}
                  </h2>
                  <p class="mt-0.5 text-xs text-slate-400 capitalize">
                    {{ room.mode }} &middot; {{ room.difficulty }} &middot; {{ room.globalIntegrity }}% Integrity
                  </p>
                </div>
                <a
                  routerLink="/arena"
                  class="btn-glow-primary rounded-md px-4 py-2 text-xs font-semibold"
                >
                  Resume Active Shift &rarr;
                </a>
              </section>
            }
          } @else {
            @if (showQuickGuide()) {
              <section appTilt3d [tiltIntensity]="3" class="panel panel-3d rounded-lg border-sky-500/35 p-5 space-y-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div class="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                      New Analyst Quick-Start
                    </div>
                    <h2 class="mt-0.5 text-base font-semibold text-white">
                      How to Understand the Logs, Play, and Win
                    </h2>
                  </div>
                  <button
                    type="button"
                    (click)="showQuickGuide.set(false)"
                    class="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:border-slate-600 hover:text-white"
                  >
                    Hide Guide
                  </button>
                </div>

                <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-3">
                    <div class="font-mono text-[10px] font-semibold text-sky-400">1. CHECK TARGET NODE</div>
                    <p class="mt-1 text-xs text-slate-300">
                      Look for the pulsing red <span class="text-rose-300 font-medium">Target</span> card (Auth, DB, Firewall, or Mail).
                    </p>
                  </div>
                  <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-3">
                    <div class="font-mono text-[10px] font-semibold text-emerald-400">2. READ LOG &amp; CLUES</div>
                    <p class="mt-1 text-xs text-slate-300">
                      Match red-flag keywords (e.g. <span class="font-mono text-slate-200">pg_sleep</span>, <span class="font-mono text-slate-200">SPF fail</span>, <span class="font-mono text-slate-200">&lt;script&gt;</span>).
                    </p>
                  </div>
                  <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-3">
                    <div class="font-mono text-[10px] font-semibold text-amber-300">3. USE HINT [H]</div>
                    <p class="mt-1 text-xs text-slate-300">
                      Not sure? Press <span class="kbd">H</span> or click Hint in Solo/Zen to narrow down the right playbook.
                    </p>
                  </div>
                  <div class="rounded-md border border-slate-800 bg-[#090d16]/90 p-3">
                    <div class="font-mono text-[10px] font-semibold text-sky-300">4. CONTAIN TO WIN</div>
                    <p class="mt-1 text-xs text-slate-300">
                      Pick option <span class="kbd">1</span>–<span class="kbd">4</span> before SLA ends. Keep Global Integrity above 0% to win.
                    </p>
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                  <div class="text-xs text-emerald-100">
                    <strong class="font-semibold text-emerald-300">First time playing?</strong>
                    Start in <strong>Zen Training</strong> — no countdown timer, no breach penalty, and free hints.
                  </div>
                  <button
                    type="button"
                    [disabled]="gameState.busy()"
                    (click)="startZenTraining()"
                    class="btn-glow-primary rounded-md px-4 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {{ gameState.busy() ? 'Launching...' : 'Start Guided Zen Training' }}
                  </button>
                </div>
              </section>
            }

            <section class="panel rounded-lg p-6 space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                <div>
                  <h1 class="text-xl font-bold text-white">New Defense Session</h1>
                  <p class="text-xs text-slate-400">
                    Select a mode and difficulty level to begin incident triage.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="showQuickGuide.set(!showQuickGuide())"
                    class="rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300 transition hover:border-sky-400 hover:text-white"
                  >
                    {{ showQuickGuide() ? 'Hide How to Play' : 'How to Play' }}
                  </button>
                  <span
                    class="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px]"
                    [class]="socket.connected() ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-sky-500/30 bg-sky-500/10 text-sky-300'"
                  >
                    <span class="h-1.5 w-1.5 rounded-full" [class]="socket.connected() ? 'glow-dot-emerald bg-emerald-400' : 'bg-sky-400'"></span>
                    {{ socket.connected() ? 'Socket Connected' : 'REST Mode Ready' }}
                  </span>
                </div>
              </div>

              <div class="space-y-2">
                <span class="block text-xs font-medium text-slate-300">Mode</span>
                <div class="grid gap-3 sm:grid-cols-3">
                  @for (m of modeOptions; track m.id) {
                    <button
                      type="button"
                      (click)="selectedMode.set(m.id)"
                      class="rounded-md border p-3.5 text-left transition"
                      [class]="selectedMode() === m.id ? 'border-sky-400 bg-sky-500/10' : 'border-slate-800 bg-[#090d16] hover:border-slate-700'"
                    >
                      <div class="flex items-center justify-between">
                        <span class="text-sm font-semibold text-white">{{ m.title }}</span>
                        <span class="font-mono text-[11px] text-slate-400">{{ m.badge }}</span>
                      </div>
                      <p class="mt-1 text-xs leading-relaxed text-slate-400">{{ m.desc }}</p>
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-2">
                <span class="block text-xs font-medium text-slate-300">Difficulty</span>
                <div class="grid gap-3 sm:grid-cols-3">
                  @for (d of difficultyOptions; track d.id) {
                    <button
                      type="button"
                      (click)="selectedDifficulty.set(d.id)"
                      class="rounded-md border p-3 text-left transition"
                      [class]="selectedDifficulty() === d.id ? 'border-emerald-400 bg-emerald-500/10' : 'border-slate-800 bg-[#090d16] hover:border-slate-700'"
                    >
                      <div class="text-sm font-semibold text-white">{{ d.id }}</div>
                      <div class="mt-0.5 text-xs text-slate-400">{{ d.subtitle }}</div>
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-2">
                <span class="block text-xs font-medium text-slate-300">Attack Vector Focus</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    (click)="selectedFocusVector.set(null)"
                    class="rounded-md border px-3 py-1.5 text-xs font-medium transition"
                    [class]="selectedFocusVector() === null ? 'border-sky-400 bg-sky-500/15 text-sky-200' : 'border-slate-800 bg-[#090d16] text-slate-400 hover:text-white'"
                  >
                    Mixed (All)
                  </button>
                  @for (vec of focusVectorOptions; track vec) {
                    <button
                      type="button"
                      (click)="selectedFocusVector.set(vec)"
                      class="rounded-md border px-3 py-1.5 font-mono text-xs transition"
                      [class]="selectedFocusVector() === vec ? 'border-sky-400 bg-sky-500/15 text-sky-200' : 'border-slate-800 bg-[#090d16] text-slate-400 hover:text-white'"
                    >
                      {{ vec }}
                    </button>
                  }
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  [disabled]="gameState.busy()"
                  (click)="launchMission()"
                  class="btn-glow-primary w-full rounded-md px-5 py-2.5 text-center text-sm font-semibold disabled:opacity-50 sm:w-auto"
                >
                  @if (gameState.busy()) {
                    Initializing...
                  } @else if (selectedMode() === 'squad') {
                    Create Squad Room
                  } @else {
                    Start {{ selectedMode() === 'zen' ? 'Zen Practice' : 'Solo Shift' }}
                  }
                </button>
                <a
                  routerLink="/cheatsheets"
                  class="w-full rounded-md border border-slate-700 bg-transparent px-4 py-2.5 text-center text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white sm:w-auto"
                >
                  Open Field Manual
                </a>
              </div>
            </section>

            <section class="panel rounded-lg p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-sm font-semibold text-white">Join Squad Room</h2>
                  <p class="text-xs text-slate-400">
                    Enter a 6-character room code or select an open lobby.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="refreshLobbies()"
                  class="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  Refresh
                </button>
              </div>

              <form [formGroup]="joinForm" (ngSubmit)="joinByCode()" class="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  formControlName="matchCode"
                  maxlength="8"
                  placeholder="Room code (e.g. SHD4K9)"
                  class="h-10 min-w-0 w-full flex-1 rounded-md border border-slate-700 bg-[#090d16] px-3 font-mono text-sm uppercase tracking-wider text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none sm:h-9"
                />
                <button
                  type="submit"
                  [disabled]="joinForm.invalid || gameState.busy()"
                  class="h-10 shrink-0 rounded-md border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 sm:h-9"
                >
                  Join Room
                </button>
              </form>

              @if (openLobbies().length > 0) {
                <div class="grid gap-2.5 sm:grid-cols-2">
                  @for (lobby of openLobbies(); track lobby.matchCode) {
                    <div class="flex items-center justify-between rounded-md border border-slate-800 bg-[#090d16] p-3">
                      <div>
                        <div class="font-mono text-sm font-semibold text-sky-400">{{ lobby.matchCode }}</div>
                        <div class="text-xs text-slate-400">
                          {{ lobby.hostCallsign }} &middot; {{ lobby.difficulty }} &middot; {{ lobby.focusVector || 'Mixed' }} &middot; {{ lobby.playerCount }}/{{ lobby.maxPlayers }}
                        </div>
                      </div>
                      <button
                        type="button"
                        (click)="gameState.joinRoom(lobby.matchCode)"
                        class="rounded bg-slate-800 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
                      >
                        Join
                      </button>
                    </div>
                  }
                </div>
              }
            </section>
          }

          <section class="panel overflow-hidden rounded-lg">
            <div class="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h2 class="text-sm font-semibold text-white">Recent Sessions</h2>
              <a routerLink="/leaderboard" class="text-xs font-medium text-sky-400 hover:text-sky-300">
                View all &rarr;
              </a>
            </div>
            @if (recentMatches().length === 0) {
              <p class="p-5 text-xs text-slate-400">
                No completed sessions yet. Start a Solo or Zen shift above to record your first report.
              </p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="border-b border-slate-800 bg-[#121927] text-slate-400">
                    <tr>
                      <th class="px-4 py-2.5 font-medium">Code</th>
                      <th class="px-4 py-2.5 font-medium">Mode</th>
                      <th class="px-4 py-2.5 font-medium">Result</th>
                      <th class="px-4 py-2.5 font-medium">Waves</th>
                      <th class="px-4 py-2.5 font-medium">Integrity</th>
                      <th class="px-4 py-2.5 font-medium">Date</th>
                      <th class="px-4 py-2.5 text-right font-medium">Report</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/80">
                    @for (m of recentMatches(); track m.id || m.matchCode) {
                      <tr class="hover:bg-slate-900/40">
                        <td class="px-4 py-2.5 font-mono text-slate-200">{{ m.matchCode }}</td>
                        <td class="px-4 py-2.5 text-slate-400 capitalize">{{ m.mode }} &middot; {{ m.difficulty }}</td>
                        <td class="px-4 py-2.5">
                          <span
                            class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                            [class]="m.outcome === 'victory' ? 'bg-emerald-500/15 text-emerald-300' : m.outcome === 'breached' ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-800 text-slate-300'"
                          >
                            {{ m.outcome }}
                          </span>
                        </td>
                        <td class="px-4 py-2.5 font-mono tabular-nums text-slate-300">
                          {{ m.wavesCleared }}/{{ m.totalWaves }}
                        </td>
                        <td class="px-4 py-2.5 font-mono tabular-nums text-slate-300">{{ m.finalIntegrity }}%</td>
                        <td class="px-4 py-2.5 text-slate-500">{{ m.completedAt | date: 'short' }}</td>
                        <td class="px-4 py-2.5 text-right">
                          <a
                            [routerLink]="['/debrief', m.id || m.matchCode]"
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
            }
          </section>
        </main>
      </div>
    </div>
  `,
})
export class LobbyComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly socket = inject(SocketService);
  protected readonly gameState = inject(GameStateService);

  protected readonly selectedMode = signal<GameMode>('solo');
  protected readonly selectedDifficulty = signal<DifficultyLevel>('Beginner');
  protected readonly selectedFocusVector = signal<AttackType | null>(null);
  protected readonly showQuickGuide = signal<boolean>(true);
  protected readonly editingProfile = signal<boolean>(false);
  protected readonly passwordNotice = signal<string | null>(null);
  protected readonly copiedCode = signal<boolean>(false);
  protected readonly openLobbies = signal<OpenSquadLobby[]>([]);
  protected readonly recentMatches = signal<MatchRecord[]>([]);

  protected readonly focusVectorOptions: AttackType[] = [
    'Phishing',
    'SQLi',
    'XSS',
    'DDoS',
    'BruteForce',
  ];

  protected readonly avatarCodes: AvatarCode[] = [
    'CYBER_SENTINEL',
    'NET_RUNNER',
    'PACKET_WARDEN',
    'ZERO_DAY_HUNTER',
  ];

  protected readonly modeOptions: Array<{ id: GameMode; title: string; badge: string; desc: string }> = [
    {
      id: 'solo',
      title: 'Solo Ops',
      badge: '1.0x XP',
      desc: 'Timed triage across 4 infrastructure nodes.',
    },
    {
      id: 'zen',
      title: 'Zen Practice',
      badge: 'Untimed',
      desc: 'No timers, breach-safe, hints enabled.',
    },
    {
      id: 'squad',
      title: 'Squad Co-Op',
      badge: '1.25x XP',
      desc: '2–4 analysts working a shared queue.',
    },
  ];

  protected readonly difficultyOptions: Array<{ id: DifficultyLevel; subtitle: string }> = [
    { id: 'Beginner', subtitle: '35s SLA · Direct IOC signatures' },
    { id: 'Intermediate', subtitle: '28s SLA · Blind probes & sprays' },
    { id: 'Advanced', subtitle: '22s SLA · AiTM, OOB & L7 floods' },
  ];

  protected readonly joinForm = this.fb.nonNullable.group({
    matchCode: ['', [Validators.required, Validators.minLength(4)]],
  });

  protected readonly profileForm = this.fb.nonNullable.group({
    callsign: ['', [Validators.required, Validators.maxLength(28)]],
    avatarCode: ['CYBER_SENTINEL' as AvatarCode],
  });

  protected readonly passwordForm = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly vectorStats = computed(() => {
    const cat = this.auth.user()?.stats?.categoryStats;
    const vectors: AttackType[] = ['Phishing', 'SQLi', 'XSS', 'DDoS', 'BruteForce'];
    return vectors.map((type) => {
      const entry = cat?.[type] || { encountered: 0, neutralized: 0 };
      const pct = entry.encountered > 0 ? Math.round((entry.neutralized / entry.encountered) * 100) : 0;
      return {
        type,
        encountered: entry.encountered,
        neutralized: entry.neutralized,
        pct,
      };
    });
  });

  protected readonly nextLevelXp = computed(() => {
    const level = this.auth.user()?.level || 1;
    return level * level * 100;
  });

  protected readonly levelProgressPct = computed(() => {
    const user = this.auth.user();
    if (!user) return 0;
    const prevFloor = (user.level - 1) * (user.level - 1) * 100;
    const nextCeil = user.level * user.level * 100;
    const span = Math.max(1, nextCeil - prevFloor);
    return Math.max(4, Math.min(100, Math.round(((user.xp - prevFloor) / span) * 100)));
  });

  protected readonly selfReady = computed(() => {
    const uid = this.auth.user()?.id;
    const player = this.gameState.room()?.players.find((p) => p.userId === uid);
    return Boolean(player?.ready);
  });

  ngOnInit(): void {
    this.gameState.init();
    void this.auth.refreshProfile();
    void this.refreshLobbies();
    void this.loadRecentMatches();
    void this.checkActiveSession();
  }

  private async checkActiveSession(): Promise<void> {
    if (this.gameState.room()) return;
    try {
      const active = await this.api.getActiveSession();
      if (active?.room) {
        this.gameState.rehydrateFromSnapshot(active);
      }
    } catch {
      
    }
  }

  async refreshLobbies(): Promise<void> {
    try {
      const rooms = await this.api.getOpenSquadRooms();
      this.openLobbies.set(rooms);
    } catch {
      this.openLobbies.set([]);
    }
  }

  private async loadRecentMatches(): Promise<void> {
    try {
      const page = await this.api.getMatchHistory(1, 5);
      this.recentMatches.set(page.items);
    } catch {
      this.recentMatches.set([]);
    }
  }

  toggleProfileEdit(): void {
    const next = !this.editingProfile();
    this.editingProfile.set(next);
    this.passwordNotice.set(null);
    this.auth.clearError();
    if (next && this.auth.user()) {
      const u = this.auth.user()!;
      this.profileForm.patchValue({
        callsign: u.callsign,
        avatarCode: u.avatarCode,
      });
    }
  }

  async saveProfile(): Promise<void> {
    if (this.profileForm.invalid) return;
    const ok = await this.auth.updateProfile(this.profileForm.getRawValue());
    if (ok) {
      this.editingProfile.set(false);
    }
  }

  async savePassword(): Promise<void> {
    if (this.passwordForm.invalid) return;
    this.passwordNotice.set(null);
    const ok = await this.auth.changePassword(this.passwordForm.getRawValue());
    if (ok) {
      this.passwordForm.reset({ currentPassword: '', newPassword: '' });
      this.passwordNotice.set('Password updated.');
    }
  }

  async launchMission(): Promise<void> {
    const mode = this.selectedMode();
    const difficulty = this.selectedDifficulty();
    const focus = this.selectedFocusVector();
    const autoLaunch = mode !== 'squad';
    const room = await this.gameState.createRoom(mode, difficulty, autoLaunch, focus);
    if (room && autoLaunch) {
      await this.router.navigate(['/arena']);
    }
  }

  async startZenTraining(): Promise<void> {
    this.selectedMode.set('zen');
    this.selectedDifficulty.set('Beginner');
    this.selectedFocusVector.set(null);
    await this.launchMission();
  }

  async joinByCode(): Promise<void> {
    if (this.joinForm.invalid) return;
    await this.gameState.joinRoom(this.joinForm.getRawValue().matchCode);
  }

  async toggleSelfReady(): Promise<void> {
    await this.gameState.toggleReady(!this.selfReady());
  }

  async copyRoomCode(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.copiedCode.set(true);
      setTimeout(() => this.copiedCode.set(false), 2000);
    } catch {
      
    }
  }

  badgeTierClass(tier: string): string {
    switch (tier) {
      case 'cyber':
        return 'bg-sky-500/15 text-sky-300';
      case 'gold':
        return 'bg-amber-500/15 text-amber-300';
      case 'silver':
        return 'bg-slate-400/15 text-slate-200';
      default:
        return 'bg-orange-500/15 text-orange-300';
    }
  }
}
