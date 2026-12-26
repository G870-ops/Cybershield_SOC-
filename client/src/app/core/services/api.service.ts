import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiEnvelope } from '../models/auth.model';
import { CheatsheetBundle } from '../models/cheatsheet.model';
import {
  ActiveWave,
  MatchRecord,
  OpenSquadLobby,
  RoomState,
  SquadChatMessage,
  WaveResolvedPayload,
} from '../models/game.model';
import { LeaderboardResponse } from '../models/leaderboard.model';
import { BackendConfigService } from './backend-config.service';

export interface ActiveSessionSnapshot {
  room: RoomState;
  wave: ActiveWave | null;
  lastWaveResult?: WaveResolvedPayload | null;
  waveHistory?: WaveResolvedPayload[];
  chatMessages?: SquadChatMessage[];
}

export interface MatchHistoryPage {
  items: MatchRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface HealthSnapshot {
  status: string;
  database: string;
  aiConfigured: boolean;
  aiModel: string;
  emailOtpConfigured?: boolean;
}

@Service()
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly backend = inject(BackendConfigService);

  async getHealth(): Promise<HealthSnapshot> {
    const res = await firstValueFrom(
      this.http.get<ApiEnvelope<HealthSnapshot>>(`${this.backend.apiBaseUrl()}/health`)
    );
    return res.data;
  }

  async getLeaderboard(limit = 30): Promise<LeaderboardResponse> {
    const res = await firstValueFrom(
      this.http.get<ApiEnvelope<LeaderboardResponse>>(
        `${this.backend.apiBaseUrl()}/leaderboard?limit=${limit}`
      )
    );
    return res.data;
  }

  async getMatchHistory(page = 1, limit = 15): Promise<MatchHistoryPage> {
    const res = await firstValueFrom(
      this.http.get<ApiEnvelope<MatchHistoryPage>>(
        `${this.backend.apiBaseUrl()}/matches/history?page=${page}&limit=${limit}`
      )
    );
    return res.data;
  }

  async getMatchByIdOrCode(idOrCode: string): Promise<MatchRecord> {
    const res = await firstValueFrom(
      this.http.get<ApiEnvelope<{ match: MatchRecord }>>(
        `${this.backend.apiBaseUrl()}/matches/${encodeURIComponent(idOrCode)}`
      )
    );
    return res.data.match;
  }

  async getOpenSquadRooms(): Promise<OpenSquadLobby[]> {
    const res = await firstValueFrom(
      this.http.get<ApiEnvelope<{ rooms: OpenSquadLobby[] }>>(
        `${this.backend.apiBaseUrl()}/matches/rooms/active`
      )
    );
    return res.data.rooms;
  }

  async getActiveSession(): Promise<ActiveSessionSnapshot | null> {
    const res = await firstValueFrom(
      this.http.get<ApiEnvelope<{ activeSession: ActiveSessionSnapshot | null }>>(
        `${this.backend.apiBaseUrl()}/matches/active-session`
      )
    );
    return res.data.activeSession;
  }

  async getCheatsheets(): Promise<CheatsheetBundle> {
    try {
      const res = await firstValueFrom(
        this.http.get<ApiEnvelope<CheatsheetBundle>>(`${this.backend.apiBaseUrl()}/cheatsheets`)
      );
      return res.data;
    } catch {
      return firstValueFrom(this.http.get<CheatsheetBundle>('data/cheatsheets.json'));
    }
  }
}
