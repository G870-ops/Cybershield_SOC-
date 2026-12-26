export type AvatarCode =
  | 'CYBER_SENTINEL'
  | 'NET_RUNNER'
  | 'PACKET_WARDEN'
  | 'ZERO_DAY_HUNTER';

export type RankTitle =
  | 'Tier-1 Recruit'
  | 'SOC Analyst I'
  | 'Threat Hunter'
  | 'Incident Commander'
  | 'CyberSentinel Prime';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'cyber';

export interface BadgeItem {
  badgeId: string;
  name: string;
  description: string;
  tier: BadgeTier;
  unlockedAt: string;
}

export interface CategoryStat {
  encountered: number;
  neutralized: number;
}

export interface OperatorStats {
  missionsPlayed: number;
  missionsWon: number;
  totalThreatsNeutralized: number;
  totalThreatsAttempted: number;
  bestAccuracy: number;
  currentStreak: number;
  bestStreak: number;
  categoryStats: {
    Phishing: CategoryStat;
    SQLi: CategoryStat;
    XSS: CategoryStat;
    DDoS: CategoryStat;
    BruteForce: CategoryStat;
  };
}

export interface OperatorProfile {
  id: string;
  username: string;
  email?: string;
  callsign: string;
  avatarCode: AvatarCode;
  role?: 'analyst' | 'admin';
  xp: number;
  level: number;
  rankTitle: RankTitle;
  stats: OperatorStats;
  badges: BadgeItem[];
  lastActiveAt: string;
  createdAt?: string;
}

export interface AuthResponseData {
  token: string;
  user: OperatorProfile;
}

export type OtpPurpose = 'login' | 'register' | 'forgot-password';

export interface OtpChallengeResponse {
  requiresOtp: boolean;
  challengeId: string;
  purpose: OtpPurpose;
  emailMasked: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  deliveryMode: 'smtp' | 'console-dev' | 'test-capture';
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}
