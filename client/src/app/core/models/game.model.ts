import { AvatarCode, BadgeItem, RankTitle } from './auth.model';

export type GameMode = 'solo' | 'zen' | 'squad';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type AttackType = 'Phishing' | 'SQLi' | 'XSS' | 'DDoS' | 'BruteForce';
export type SocNodeId = 'authGateway' | 'coreDatabase' | 'edgeFirewall' | 'mailRelay';
export type SeverityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type MatchOutcome = 'victory' | 'breached' | 'aborted';
export type RoomStatus = 'lobby' | 'active' | 'between_waves' | 'completed';

export interface NodeHealthSnapshot {
  authGateway: number;
  coreDatabase: number;
  edgeFirewall: number;
  mailRelay: number;
}

export interface RoomPlayer {
  userId: string;
  username: string;
  callsign: string;
  avatarCode: AvatarCode;
  level: number;
  rankTitle: RankTitle;
  ready: boolean;
  connected: boolean;
  xpEarned: number;
  correctCount: number;
  attemptCount: number;
  streak: number;
  accuracy: number;
}

export interface SquadChatMessage {
  id: string;
  userId: string;
  callsign: string;
  avatarCode: AvatarCode;
  message: string;
  timestamp: string;
}

export interface RoomState {
  matchCode: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  focusVector?: AttackType | null;
  status: RoomStatus;
  hostUserId: string;
  totalWaves: number;
  wavesCleared: number;
  currentWaveIndex: number;
  nodeHealth: NodeHealthSnapshot;
  globalIntegrity: number;
  allowHints: boolean;
  breachSafe: boolean;
  maxPlayers: number;
  players: RoomPlayer[];
  chatMessages: SquadChatMessage[];
}

export interface DefenseOption {
  id: string;
  label: string;
  category: string;
  description: string;
}

export interface SocNodeMeta {
  id: SocNodeId;
  name: string;
  shortName: string;
  role: string;
}

export interface ActiveWave {
  waveNumber: number;
  attackType: AttackType;
  targetNode: SocNodeId;
  targetNodeMeta?: SocNodeMeta;
  severity: SeverityLevel;
  title: string;
  logPayload: string;
  indicators: string[];
  options: DefenseOption[];
  timeLimitMs: number | null;
  startedAt: number;
  expiresAt: number | null;
  aiSource: 'gemini' | 'fallback-curated';
}

export interface WaveLogItem {
  waveNumber: number;
  attackType: AttackType;
  targetNode: SocNodeId;
  severity: SeverityLevel;
  title: string;
  logPayload: string;
  indicators: string[];
  correctActionId: string;
  correctActionLabel: string;
  selectedActionId: string | null;
  resolvedByUserId: string | null;
  resolvedByCallsign: string | null;
  isCorrect: boolean;
  integrityDelta: number;
  xpAwarded: number;
  responseTimeMs: number | null;
  aiExplanation: string;
  mitigationTip: string;
}

export interface WaveResolvedPayload extends WaveLogItem {
  matchCode: string;
  timedOut: boolean;
  nodeHealth: NodeHealthSnapshot;
  globalIntegrity: number;
  wavesCleared: number;
  totalWaves: number;
  hasNextWave: boolean;
  autoAdvanceMs: number | null;
  players: RoomPlayer[];
}

export interface MatchPlayerSummary {
  userId: string;
  username: string;
  callsign: string;
  avatarCode?: AvatarCode;
  xp?: number;
  level?: number;
  rankTitle?: RankTitle;
  xpEarned: number;
  correctCount: number;
  attemptCount: number;
  accuracy: number;
  fastestResponseMs: number | null;
  unlockedBadges: Array<BadgeItem | string>;
}

export interface MatchRecord {
  id?: string;
  matchId?: string;
  matchCode: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  outcome: MatchOutcome;
  finalIntegrity: number;
  totalWaves: number;
  wavesCleared: number;
  durationSeconds: number;
  nodeHealthSnapshot: NodeHealthSnapshot;
  players: MatchPlayerSummary[];
  waveLogs: WaveLogItem[];
  aiSource: 'gemini' | 'fallback-curated';
  completedAt: string;
  afterActionSummary?: string;
  persisted?: boolean;
}

export interface OpenSquadLobby {
  matchCode: string;
  difficulty: DifficultyLevel;
  focusVector?: AttackType | null;
  hostCallsign: string;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}
