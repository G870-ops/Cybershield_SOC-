import mongoose from 'mongoose';

export const GAME_MODES = ['solo', 'zen', 'squad'];
export const DIFFICULTY_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const ATTACK_TYPES = ['Phishing', 'SQLi', 'XSS', 'DDoS', 'BruteForce'];
export const SOC_NODES = ['authGateway', 'coreDatabase', 'edgeFirewall', 'mailRelay'];
export const SEVERITY_LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const MATCH_OUTCOMES = ['victory', 'breached', 'aborted'];

function nodeHealthField() {
  return {
    type: Number,
    default: 100,
    min: 0,
    max: 100,
  };
}

const playerResultSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },
    callsign: {
      type: String,
      required: true,
      trim: true,
    },
    xpEarned: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    correctCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    accuracy: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100,
    },
    fastestResponseMs: {
      type: Number,
      default: null,
      min: 0,
    },
    unlockedBadges: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const waveLogSchema = new mongoose.Schema(
  {
    waveNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    attackType: {
      type: String,
      enum: ATTACK_TYPES,
      required: true,
    },
    targetNode: {
      type: String,
      enum: SOC_NODES,
      required: true,
    },
    severity: {
      type: String,
      enum: SEVERITY_LEVELS,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    logPayload: {
      type: String,
      required: true,
    },
    indicators: {
      type: [String],
      default: [],
    },
    correctActionId: {
      type: String,
      required: true,
    },
    correctActionLabel: {
      type: String,
      required: true,
    },
    selectedActionId: {
      type: String,
      default: null,
    },
    resolvedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedByCallsign: {
      type: String,
      default: null,
    },
    isCorrect: {
      type: Boolean,
      required: true,
    },
    integrityDelta: {
      type: Number,
      required: true,
    },
    xpAwarded: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    responseTimeMs: {
      type: Number,
      default: null,
      min: 0,
    },
    aiExplanation: {
      type: String,
      required: true,
    },
    mitigationTip: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const matchHistorySchema = new mongoose.Schema(
  {
    matchCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    mode: {
      type: String,
      enum: GAME_MODES,
      required: true,
    },
    difficulty: {
      type: String,
      enum: DIFFICULTY_LEVELS,
      required: true,
    },
    outcome: {
      type: String,
      enum: MATCH_OUTCOMES,
      required: true,
    },
    finalIntegrity: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    totalWaves: {
      type: Number,
      required: true,
      min: 1,
    },
    wavesCleared: {
      type: Number,
      required: true,
      min: 0,
    },
    durationSeconds: {
      type: Number,
      required: true,
      min: 0,
    },
    nodeHealthSnapshot: {
      authGateway: nodeHealthField(),
      coreDatabase: nodeHealthField(),
      edgeFirewall: nodeHealthField(),
      mailRelay: nodeHealthField(),
    },
    players: {
      type: [playerResultSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 4,
        message: 'A mission must record between 1 and 4 players',
      },
    },
    waveLogs: {
      type: [waveLogSchema],
      default: [],
    },
    aiSource: {
      type: String,
      enum: ['gemini', 'fallback-curated'],
      default: 'gemini',
    },
    completedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

matchHistorySchema.index({ 'players.userId': 1, completedAt: -1 });
matchHistorySchema.index({ mode: 1, difficulty: 1, completedAt: -1 });
matchHistorySchema.index({ matchCode: 1 });

const MatchHistory = mongoose.model('MatchHistory', matchHistorySchema);
export default MatchHistory;
