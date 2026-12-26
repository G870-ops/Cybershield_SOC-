import { AvatarCode, RankTitle } from './auth.model';

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  callsign: string;
  avatarCode: AvatarCode;
  xp: number;
  level: number;
  rankTitle: RankTitle;
  missionsPlayed: number;
  missionsWon: number;
  bestAccuracy: number;
  bestStreak: number;
  badgesCount: number;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  currentUserRank: number | null;
}
