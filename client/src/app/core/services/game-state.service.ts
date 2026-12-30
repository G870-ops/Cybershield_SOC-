import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ActiveWave,
  AttackType,
  DifficultyLevel,
  GameMode,
  MatchRecord,
  RoomState,
  SquadChatMessage,
  WaveResolvedPayload,
} from '../models/game.model';
import { AuthService } from './auth.service';
import { ActiveSessionSnapshot } from './api.service';
import { BackendConfigService } from './backend-config.service';
import { SocketService } from './socket.service';
import { SoundService } from './sound.service';

interface RestEnvelope<T> {
  success: boolean;
  data: T;
}

@Service()
export class GameStateService {
  private readonly http = inject(HttpClient);
  private readonly backend = inject(BackendConfigService);
  private readonly socket = inject(SocketService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly sound = inject(SoundService);

  private readonly roomSignal = signal<RoomState | null>(null);
  private readonly activeWaveSignal = signal<ActiveWave | null>(null);
  private readonly lastWaveResultSignal = signal<WaveResolvedPayload | null>(null);
  private readonly waveHistorySignal = signal<WaveResolvedPayload[]>([]);
  private readonly hintSignal = signal<string | null>(null);
  private readonly chatMessagesSignal = signal<SquadChatMessage[]>([]);
  private readonly latestMatchSignal = signal<MatchRecord | null>(null);
  private readonly timeLeftMsSignal = signal<number | null>(null);
  private readonly busySignal = signal<boolean>(false);
  private readonly errorSignal = signal<string | null>(null);
  private readonly restSessionSignal = signal<boolean>(false);

  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private restAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
  private listenersBound = false;

  readonly room = this.roomSignal.asReadonly();
  readonly activeWave = this.activeWaveSignal.asReadonly();
  readonly lastWaveResult = this.lastWaveResultSignal.asReadonly();
  readonly waveHistory = this.waveHistorySignal.asReadonly();
  readonly activeHint = this.hintSignal.asReadonly();
  readonly chatMessages = this.chatMessagesSignal.asReadonly();
  readonly latestMatch = this.latestMatchSignal.asReadonly();
  readonly timeLeftMs = this.timeLeftMsSignal.asReadonly();
  readonly busy = this.busySignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();

  readonly isHost = computed(() => {
    const room = this.roomSignal();
    const user = this.auth.user();
    return Boolean(room && user && room.hostUserId === user.id);
  });

  readonly timeLeftSeconds = computed(() => {
    const ms = this.timeLeftMsSignal();
    return ms === null ? null : Math.max(0, Math.ceil(ms / 1000));
  });

  readonly countdownPercent = computed(() => {
    const wave = this.activeWaveSignal();
    const left = this.timeLeftMsSignal();
    if (!wave?.timeLimitMs || left === null) {
      return 100;
    }
    return Math.max(0, Math.min(100, Math.round((left / wave.timeLimitMs) * 100)));
  });

  init(): void {
    if (!this.auth.isAuthenticated()) {
      return;
    }
    this.bindSocketListeners();
    this.socket.ensureConnected();
  }

  clearError(): void {
    this.errorSignal.set(null);
  }

  async createRoom(
    mode: GameMode,
    difficulty: DifficultyLevel,
    autoLaunch = false,
    focusVector: AttackType | null = null
  ): Promise<RoomState | null> {
    this.init();
    this.busySignal.set(true);
    this.errorSignal.set(null);
    this.resetWaveSignals();

    if (mode !== 'squad' && !this.socket.connected()) {
      try {
        const res = await firstValueFrom(
          this.http.post<RestEnvelope<{ room: RoomState; wave: ActiveWave }>>(
            `${this.backend.apiBaseUrl()}/matches/session/start`,
            { mode, difficulty, focusVector }
          )
        );
        this.restSessionSignal.set(true);
        this.roomSignal.set(res.data.room);
        this.chatMessagesSignal.set(res.data.room.chatMessages || []);
        this.sound.playIncoming();
        this.applyIncomingWave(res.data.wave);
        if (autoLaunch) {
          void this.router.navigate(['/arena']);
        }
        return res.data.room;
      } catch (err) {
        this.errorSignal.set(this.extractHttpError(err, 'Unable to start defense session'));
        return null;
      } finally {
        this.busySignal.set(false);
      }
    }

    if (mode === 'squad' && !this.socket.connected()) {
      this.busySignal.set(false);
      this.errorSignal.set(
        'Squad Co-Op requires a live WebSocket server. Solo Ops and Zen Practice work without WebSockets.'
      );
      return null;
    }

    this.restSessionSignal.set(false);

    try {
      const ack = await this.socket.emitAck<{ ok: boolean; room: RoomState }>('room:create', {
        mode,
        difficulty,
        focusVector,
      });
      this.roomSignal.set(ack.room);
      this.chatMessagesSignal.set(ack.room.chatMessages || []);

      if (autoLaunch) {
        await this.startMatch(ack.room.matchCode);
      }
      return ack.room;
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Unable to create mission room');
      return null;
    } finally {
      this.busySignal.set(false);
    }
  }

  async joinRoom(matchCode: string): Promise<RoomState | null> {
    this.init();
    this.busySignal.set(true);
    this.errorSignal.set(null);
    this.resetWaveSignals();

    try {
      const ack = await this.socket.emitAck<{
        ok: boolean;
        room: RoomState;
        wave?: ActiveWave | null;
      }>('room:join', { matchCode: matchCode.trim().toUpperCase() });
      this.roomSignal.set(ack.room);
      this.chatMessagesSignal.set(ack.room.chatMessages || []);
      if (ack.wave) {
        this.applyIncomingWave(ack.wave);
      }
      if (ack.room.status !== 'lobby') {
        void this.router.navigate(['/arena']);
      }
      return ack.room;
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Unable to join mission room');
      return null;
    } finally {
      this.busySignal.set(false);
    }
  }

  async toggleReady(ready: boolean): Promise<void> {
    const code = this.roomSignal()?.matchCode;
    if (!code) return;
    try {
      const ack = await this.socket.emitAck<{ ok: boolean; room: RoomState }>('room:ready', {
        matchCode: code,
        ready,
      });
      this.roomSignal.set(ack.room);
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Failed to update readiness');
    }
  }

  async startMatch(explicitCode?: string): Promise<void> {
    const code = explicitCode || this.roomSignal()?.matchCode;
    if (!code) return;
    this.busySignal.set(true);
    this.errorSignal.set(null);
    this.latestMatchSignal.set(null);

    try {
      const ack = await this.socket.emitAck<{
        ok: boolean;
        room: RoomState;
        wave?: ActiveWave;
      }>('match:start', { matchCode: code });
      this.roomSignal.set(ack.room);
      if (ack.wave) {
        this.applyIncomingWave(ack.wave);
      }
      void this.router.navigate(['/arena']);
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Failed to launch SOC mission');
    } finally {
      this.busySignal.set(false);
    }
  }

  async submitMitigation(actionId: string): Promise<void> {
    const room = this.roomSignal();
    const wave = this.activeWaveSignal();
    if (!room || !wave || this.busySignal()) return;

    this.busySignal.set(true);
    this.errorSignal.set(null);

    if (this.restSessionSignal()) {
      try {
        const res = await firstValueFrom(
          this.http.post<
            RestEnvelope<{
              room: RoomState;
              resolution: WaveResolvedPayload;
              match: MatchRecord | null;
            }>
          >(`${this.backend.apiBaseUrl()}/matches/session/${room.matchCode}/submit`, {
            actionId,
          })
        );
        this.roomSignal.set(res.data.room);
        this.handleWaveResolved(res.data.resolution);
        if (res.data.match) {
          this.handleMatchEnded(res.data.match);
        } else if (res.data.resolution.autoAdvanceMs) {
          this.clearRestAdvanceTimer();
          this.restAdvanceTimer = setTimeout(() => {
            void this.advanceWave();
          }, res.data.resolution.autoAdvanceMs);
        }
      } catch (err) {
        this.errorSignal.set(this.extractHttpError(err, 'Mitigation submission failed'));
      } finally {
        this.busySignal.set(false);
      }
      return;
    }

    try {
      await this.socket.emitAck('wave:submit', {
        matchCode: room.matchCode,
        waveNumber: wave.waveNumber,
        actionId,
      });
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Mitigation submission failed');
    } finally {
      this.busySignal.set(false);
    }
  }

  async advanceWave(): Promise<void> {
    const room = this.roomSignal();
    if (!room) return;
    this.clearRestAdvanceTimer();
    this.busySignal.set(true);

    if (this.restSessionSignal()) {
      try {
        const res = await firstValueFrom(
          this.http.post<RestEnvelope<{ room: RoomState; wave: ActiveWave | null }>>(
            `${this.backend.apiBaseUrl()}/matches/session/${room.matchCode}/advance`,
            {}
          )
        );
        this.roomSignal.set(res.data.room);
        if (res.data.wave) {
          this.sound.playIncoming();
          this.applyIncomingWave(res.data.wave);
        }
      } catch (err) {
        this.errorSignal.set(this.extractHttpError(err, 'Unable to advance wave'));
      } finally {
        this.busySignal.set(false);
      }
      return;
    }

    try {
      await this.socket.emitAck('wave:advance', { matchCode: room.matchCode });
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Unable to advance wave');
    } finally {
      this.busySignal.set(false);
    }
  }

  async requestHint(): Promise<void> {
    const room = this.roomSignal();
    const wave = this.activeWaveSignal();
    if (!room || !wave) return;

    if (this.restSessionSignal()) {
      try {
        const res = await firstValueFrom(
          this.http.post<RestEnvelope<{ hint: string }>>(
            `${this.backend.apiBaseUrl()}/matches/session/${room.matchCode}/hint`,
            { waveNumber: wave.waveNumber }
          )
        );
        this.hintSignal.set(res.data.hint);
      } catch (err) {
        this.errorSignal.set(this.extractHttpError(err, 'Hint unavailable'));
      }
      return;
    }

    try {
      const ack = await this.socket.emitAck<{ ok: boolean; hint: string }>('wave:hint', {
        matchCode: room.matchCode,
        waveNumber: wave.waveNumber,
      });
      this.hintSignal.set(ack.hint);
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Hint unavailable');
    }
  }

  async sendChat(message: string): Promise<void> {
    const room = this.roomSignal();
    if (!room || !message.trim()) return;
    try {
      await this.socket.emitAck('squad:chat', {
        matchCode: room.matchCode,
        message: message.trim(),
      });
    } catch (err) {
      this.errorSignal.set(err instanceof Error ? err.message : 'Failed to transmit message');
    }
  }

  async abortMatch(): Promise<void> {
    const room = this.roomSignal();
    if (!room) {
      void this.router.navigate(['/lobby']);
      return;
    }
    this.clearRestAdvanceTimer();
    this.busySignal.set(true);

    if (this.restSessionSignal()) {
      try {
        const res = await firstValueFrom(
          this.http.post<RestEnvelope<{ match: MatchRecord }>>(
            `${this.backend.apiBaseUrl()}/matches/session/${room.matchCode}/abort`,
            {}
          )
        );
        this.handleMatchEnded(res.data.match);
      } catch {
        this.clearSession();
        void this.router.navigate(['/lobby']);
      } finally {
        this.busySignal.set(false);
      }
      return;
    }

    try {
      await this.socket.emitAck('match:abort', { matchCode: room.matchCode });
    } catch {
      this.clearSession();
      void this.router.navigate(['/lobby']);
    } finally {
      this.busySignal.set(false);
    }
  }

  async leaveLobby(): Promise<void> {
    const room = this.roomSignal();
    if (room && !this.restSessionSignal()) {
      try {
        await this.socket.emitAck('room:leave', { matchCode: room.matchCode });
      } catch {
        
      }
    }
    this.clearSession();
  }

  rehydrateFromSnapshot(snapshot: ActiveSessionSnapshot): void {
    this.init();
    this.restSessionSignal.set(!this.socket.connected() && snapshot.room.mode !== 'squad');
    this.roomSignal.set(snapshot.room);
    this.chatMessagesSignal.set(snapshot.chatMessages || snapshot.room.chatMessages || []);
    if (snapshot.waveHistory) {
      this.waveHistorySignal.set(snapshot.waveHistory);
    }
    if (snapshot.wave) {
      this.applyIncomingWave(snapshot.wave);
    } else if (snapshot.lastWaveResult) {
      this.stopCountdown();
      this.activeWaveSignal.set(null);
      this.lastWaveResultSignal.set(snapshot.lastWaveResult);
    }
  }

  clearSession(): void {
    this.stopCountdown();
    this.roomSignal.set(null);
    this.resetWaveSignals();
  }

  private resetWaveSignals(): void {
    this.stopCountdown();
    this.clearRestAdvanceTimer();
    this.activeWaveSignal.set(null);
    this.lastWaveResultSignal.set(null);
    this.waveHistorySignal.set([]);
    this.hintSignal.set(null);
    this.chatMessagesSignal.set([]);
  }

  private handleWaveResolved(payload: WaveResolvedPayload): void {
    this.stopCountdown();
    if (payload.isCorrect) {
      this.sound.playContained();
    } else {
      this.sound.playMissed();
    }
    this.lastWaveResultSignal.set(payload);
    this.waveHistorySignal.update((prev) =>
      prev.some((item) => item.waveNumber === payload.waveNumber) ? prev : [...prev, payload]
    );
    this.activeWaveSignal.set(null);
  }

  private handleMatchEnded(summary: MatchRecord): void {
    this.stopCountdown();
    this.clearRestAdvanceTimer();
    this.activeWaveSignal.set(null);
    if (summary.persisted === false) {
      this.clearSession();
      void this.router.navigate(['/lobby']);
      return;
    }

    if (summary.outcome === 'victory') {
      this.sound.playVictory();
    }
    this.latestMatchSignal.set(summary);
    void this.auth.refreshProfile();
    const targetId = summary.matchId || summary.matchCode;
    this.roomSignal.set(null);
    void this.router.navigate(['/debrief', targetId]);
  }

  private clearRestAdvanceTimer(): void {
    if (this.restAdvanceTimer) {
      clearTimeout(this.restAdvanceTimer);
      this.restAdvanceTimer = null;
    }
  }

  private extractHttpError(err: unknown, fallback: string): string {
    const httpErr = err as { error?: { error?: { message?: string }; message?: string }; message?: string };
    return httpErr?.error?.error?.message || httpErr?.error?.message || httpErr?.message || fallback;
  }

  private bindSocketListeners(): void {
    if (this.listenersBound) {
      return;
    }
    this.listenersBound = true;

    this.socket.on<RoomState>('room:state', (room) => {
      this.roomSignal.set(room);
      if (room.chatMessages?.length) {
        this.chatMessagesSignal.set(room.chatMessages);
      }
      if (room.status === 'active' && this.router.url !== '/arena') {
        void this.router.navigate(['/arena']);
      }
    });

    this.socket.on<ActiveSessionSnapshot>('room:rehydrated', (snapshot) => {
      this.rehydrateFromSnapshot(snapshot);
    });

    this.socket.on<ActiveWave>('wave:incoming', (wave) => {
      this.sound.playIncoming();
      this.applyIncomingWave(wave);
      if (this.router.url !== '/arena') {
        void this.router.navigate(['/arena']);
      }
    });

    this.socket.on<WaveResolvedPayload>('wave:resolved', (payload) => {
      this.handleWaveResolved(payload);
    });

    this.socket.on<{ waveNumber: number; hint: string }>('wave:hint_response', (payload) => {
      this.hintSignal.set(payload.hint);
    });

    this.socket.on<SquadChatMessage>('squad:chat_message', (msg) => {
      this.chatMessagesSignal.update((prev) => [...prev.slice(-49), msg]);
    });

    this.socket.on<MatchRecord>('match:ended', (summary) => {
      this.handleMatchEnded(summary);
    });

    this.socket.on<{ message: string }>('room:error', (err) => {
      this.errorSignal.set(err.message);
    });
  }

  private applyIncomingWave(wave: ActiveWave): void {
    this.lastWaveResultSignal.set(null);
    this.hintSignal.set(null);
    this.activeWaveSignal.set(wave);
    this.startCountdown(wave);
  }

  private startCountdown(wave: ActiveWave): void {
    this.stopCountdown();
    if (!wave.expiresAt) {
      this.timeLeftMsSignal.set(null);
      return;
    }

    const updateRemaining = () => {
      const remaining = Math.max(0, (wave.expiresAt || 0) - Date.now());
      this.timeLeftMsSignal.set(remaining);
      if (remaining <= 0) {
        this.stopCountdown();
        if (this.restSessionSignal()) {
          void this.submitMitigation('__TIMEOUT__');
        }
      }
    };

    updateRemaining();
    this.countdownTimer = setInterval(updateRemaining, 200);
  }

  private stopCountdown(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.timeLeftMsSignal.set(null);
  }
}
