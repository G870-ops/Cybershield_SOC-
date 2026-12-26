import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const RANK_TITLES = [
  'Tier-1 Recruit',
  'SOC Analyst I',
  'Threat Hunter',
  'Incident Commander',
  'CyberSentinel Prime',
];

export const AVATAR_CODES = [
  'CYBER_SENTINEL',
  'NET_RUNNER',
  'PACKET_WARDEN',
  'ZERO_DAY_HUNTER',
];

export const BADGE_TIERS = ['bronze', 'silver', 'gold', 'cyber'];

const RANK_THRESHOLDS = [
  { minLevel: 15, title: 'CyberSentinel Prime' },
  { minLevel: 10, title: 'Incident Commander' },
  { minLevel: 6, title: 'Threat Hunter' },
  { minLevel: 3, title: 'SOC Analyst I' },
  { minLevel: 1, title: 'Tier-1 Recruit' },
];

export function calculateRankFromXp(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0);
  const level = Math.floor(Math.sqrt(safeXp / 100)) + 1;
  const matched = RANK_THRESHOLDS.find((entry) => level >= entry.minLevel);
  return {
    level,
    rankTitle: matched ? matched.title : 'Tier-1 Recruit',
  };
}

function createCategoryStatSchema() {
  return new mongoose.Schema(
    {
      encountered: { type: Number, default: 0, min: 0 },
      neutralized: { type: Number, default: 0, min: 0 },
    },
    { _id: false }
  );
}

const badgeSchema = new mongoose.Schema(
  {
    badgeId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    tier: { type: String, enum: BADGE_TIERS, default: 'bronze' },
    unlockedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Operator username is required'],
      unique: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [24, 'Username cannot exceed 24 characters'],
      match: [/^[a-zA-Z0-9_-]+$/, 'Username may only contain letters, numbers, _ and -'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
    },
    callsign: {
      type: String,
      trim: true,
      maxlength: [28, 'Callsign cannot exceed 28 characters'],
    },
    avatarCode: {
      type: String,
      enum: AVATAR_CODES,
      default: 'CYBER_SENTINEL',
    },
    role: {
      type: String,
      enum: ['analyst', 'admin'],
      default: 'analyst',
    },
    emailVerified: {
      type: Boolean,
      default: true,
    },
    xp: {
      type: Number,
      default: 0,
      min: 0,
    },
    level: {
      type: Number,
      default: 1,
      min: 1,
    },
    rankTitle: {
      type: String,
      enum: RANK_TITLES,
      default: 'Tier-1 Recruit',
    },
    stats: {
      missionsPlayed: { type: Number, default: 0, min: 0 },
      missionsWon: { type: Number, default: 0, min: 0 },
      totalThreatsNeutralized: { type: Number, default: 0, min: 0 },
      totalThreatsAttempted: { type: Number, default: 0, min: 0 },
      bestAccuracy: { type: Number, default: 0, min: 0, max: 100 },
      currentStreak: { type: Number, default: 0, min: 0 },
      bestStreak: { type: Number, default: 0, min: 0 },
      categoryStats: {
        Phishing: { type: createCategoryStatSchema(), default: () => ({}) },
        SQLi: { type: createCategoryStatSchema(), default: () => ({}) },
        XSS: { type: createCategoryStatSchema(), default: () => ({}) },
        DDoS: { type: createCategoryStatSchema(), default: () => ({}) },
        BruteForce: { type: createCategoryStatSchema(), default: () => ({}) },
      },
    },
    badges: {
      type: [badgeSchema],
      default: [],
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

userSchema.index({ xp: -1, 'stats.bestAccuracy': -1 });

userSchema.pre('save', async function () {
  if (!this.callsign) {
    this.callsign = this.username;
  }

  
  if (this.isModified('passwordHash') && !/^\$2[aby]\$\d{2}\$/.test(this.passwordHash)) {
    const salt = await bcrypt.genSalt(12);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  }

  if (this.isNew || this.isModified('xp')) {
    const { level, rankTitle } = calculateRankFromXp(this.xp);
    this.level = level;
    this.rankTitle = rankTitle;
  }
});

userSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toPublicProfile = function () {
  return {
    id: this._id,
    username: this.username,
    callsign: this.callsign || this.username,
    avatarCode: this.avatarCode,
    xp: this.xp,
    level: this.level,
    rankTitle: this.rankTitle,
    stats: this.stats,
    badges: this.badges,
    lastActiveAt: this.lastActiveAt,
  };
};

userSchema.methods.toAuthProfile = function () {
  return {
    ...this.toPublicProfile(),
    email: this.email,
    emailVerified: this.emailVerified !== false,
    role: this.role,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model('User', userSchema);
export default User;
