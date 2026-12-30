import crypto from 'node:crypto';
import {
  ATTACK_TYPES,
  DIFFICULTY_LEVELS,
  GAME_MODES,
  SOC_NODES,
} from '../models/MatchHistory.js';
import { SOC_NODE_METADATA } from './curatedIncidents.js';
import { generateAfterActionSummary, generateSocWave } from './geminiService.js';
import {
  deleteActiveGameSessionByCode,
  findActiveGameSessionByCode,
  findActiveGameSessionByUser,
  recordCompletedMatch,
  saveActiveGameSession,
} from './persistenceService.js';

export const MODE_CONFIG = {
  solo: {
    label: 'Solo Operations',
    totalWaves: { Beginner: 5, Intermediate: 6, Advanced: 7 },
    waveDurationMs: { Beginner: 35000, Intermediate: 28000, Advanced: 22000 },
    xpMultiplier: 1.0,
    maxPlayers: 1,
    allowHints: false,
    breachSafe: false,
    autoAdvanceMs: 4200,
  },
  zen: {
    label: 'Zen Training',
    totalWaves: { Beginner: 5, Intermediate: 5, Advanced: 6 },
    waveDurationMs: { Beginner: null, Intermediate: null, Advanced: null },
    xpMultiplier: 0.75,
    maxPlayers: 1,
    allowHints: true,
    breachSafe: true,
    autoAdvanceMs: null, 
  },
  squad: {
    label: 'Squad Co-Op',
    totalWaves: { Beginner: 6, Intermediate: 7, Advanced: 8 },
    waveDurationMs: { Beginner: 35000, Intermediate: 28000, Advanced: 24000 },
    xpMultiplier: 1.25,
    maxPlayers: 4,
    allowHints: true,
    breachSafe: false,
    autoAdvanceMs: 4500,
  },
};

const BASE_WAVE_XP = {
  Beginner: 50,
  Intermediate: 75,
  Advanced: 100,
};

const VICTORY_BONUS_XP = {
  Beginner: 100,
  Intermediate: 150,
  Advanced: 200,
};

const SEVERITY_NODE_DAMAGE = {
  LOW: 15,
  MEDIUM: 25,
  HIGH: 35,
  CRITICAL: 45,
};

const MATCH_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createEmptyCategoryDelta() {
  return ATTACK_TYPES.reduce((acc, type) => {
    acc[type] = { encountered: 0, neutralized: 0 };
    return acc;
  }, {});
}

function computeGlobalIntegrity(nodeHealth) {
  const sum = SOC_NODES.reduce((total, node) => total + (nodeHealth[node] ?? 100), 0);
  return Math.round(sum / SOC_NODES.length);
}

export class SocGameEngine {
  constructor() {
    this.rooms = new Map();
    this.userActiveRoom = new Map();
    this.emitter = null;
  }

  setEmitter(emitterFn) {
    this.emitter = emitterFn;
  }

  emit(matchCode, eventName, payload) {
    if (this.emitter) {
      this.emitter(matchCode, eventName, payload);
    }
  }

  generateMatchCode() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        const idx = crypto.randomInt(0, MATCH_CODE_CHARS.length);
        code += MATCH_CODE_CHARS[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    return `SOC${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }

  createRoom({ user, mode = 'solo', difficulty = 'Beginner', focusVector = null }) {
    const cleanMode = GAME_MODES.includes(mode) ? mode : 'solo';
    const cleanDifficulty = DIFFICULTY_LEVELS.includes(difficulty) ? difficulty : 'Beginner';
    const cleanFocus = ATTACK_TYPES.includes(focusVector) ? focusVector : null;
    const config = MODE_CONFIG[cleanMode];

    const userId = String(user.id || user._id);
    const previousCode = this.userActiveRoom.get(userId);
    if (previousCode && this.rooms.has(previousCode)) {
      const prevRoom = this.rooms.get(previousCode);
      if (prevRoom.status === 'lobby') {
        this.leaveRoom({ matchCode: previousCode, userId });
      }
    }

    const matchCode = this.generateMatchCode();
    const totalWaves = config.totalWaves[cleanDifficulty];

    const room = {
      matchCode,
      mode: cleanMode,
      difficulty: cleanDifficulty,
      focusVector: cleanFocus,
      status: 'lobby', // lobby | active | between_waves | completed
      hostUserId: userId,
      totalWaves,
      wavesCleared: 0,
      currentWaveIndex: 0,
      nodeHealth: {
        authGateway: 100,
        coreDatabase: 100,
        edgeFirewall: 100,
        mailRelay: 100,
      },
      globalIntegrity: 100,
      players: new Map(),
      usedIncidentIds: new Set(),
      waveLogs: [],
      aiSourcesUsed: new Set(),
      currentWave: null,
      resolvingWave: false,
      waveTimer: null,
      advanceTimer: null,
      cleanupTimer: null,
      startedAt: null,
      chatMessages: [],
      hintsUsed: 0,
      createdAt: Date.now(),
    };

    room.players.set(userId, this.createPlayerState(user, true));
    this.rooms.set(matchCode, room);
    this.userActiveRoom.set(userId, matchCode);

    return this.sanitizeRoomState(room);
  }

  createPlayerState(user, ready = false) {
    const userId = String(user.id || user._id);
    return {
      userId,
      username: user.username,
      callsign: user.callsign || user.username,
      avatarCode: user.avatarCode || 'CYBER_SENTINEL',
      level: user.level || 1,
      rankTitle: user.rankTitle || 'Tier-1 Recruit',
      ready,
      connected: true,
      xpEarned: 0,
      correctCount: 0,
      attemptCount: 0,
      fastestResponseMs: null,
      streak: user.stats?.currentStreak || 0,
      categoryDelta: createEmptyCategoryDelta(),
    };
  }

  joinRoom({ matchCode, user }) {
    const code = String(matchCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      throw new Error(`Mission room ${code} does not exist or has expired`);
    }

    const userId = String(user.id || user._id);
    const existing = room.players.get(userId);
    if (existing) {
      existing.connected = true;
      this.userActiveRoom.set(userId, code);
      return this.sanitizeRoomState(room);
    }

    if (room.status !== 'lobby') {
      throw new Error('Cannot join a mission that is already underway');
    }

    const maxPlayers = MODE_CONFIG[room.mode].maxPlayers;
    if (room.players.size >= maxPlayers) {
      throw new Error(`Room ${code} is already at maximum capacity (${maxPlayers} analysts)`);
    }

    room.players.set(userId, this.createPlayerState(user, false));
    this.userActiveRoom.set(userId, code);
    this.emit(code, 'room:state', this.sanitizeRoomState(room));
    return this.sanitizeRoomState(room);
  }

  setPlayerReady({ matchCode, userId, ready }) {
    const room = this.getRoomOrThrow(matchCode);
    const player = room.players.get(String(userId));
    if (!player) {
      throw new Error('Operator is not assigned to this room');
    }
    player.ready = Boolean(ready);
    const snapshot = this.sanitizeRoomState(room);
    this.emit(room.matchCode, 'room:state', snapshot);
    return snapshot;
  }

  setPlayerConnection({ userId, connected }) {
    const code = this.userActiveRoom.get(String(userId));
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;

    const player = room.players.get(String(userId));
    if (!player) return null;

    player.connected = connected;
    this.emit(code, 'room:state', this.sanitizeRoomState(room));
    return code;
  }

  leaveRoom({ matchCode, userId }) {
    const code = String(matchCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return null;

    const uid = String(userId);
    if (!room.players.has(uid)) return null;

    if (room.status === 'lobby') {
      room.players.delete(uid);
      if (this.userActiveRoom.get(uid) === code) {
        this.userActiveRoom.delete(uid);
      }

      if (room.players.size === 0) {
        this.clearRoomTimers(room);
        this.rooms.delete(code);
        return null;
      }

      if (room.hostUserId === uid) {
        const nextHost = room.players.values().next().value;
        room.hostUserId = nextHost.userId;
        nextHost.ready = true;
      }

      const snapshot = this.sanitizeRoomState(room);
      this.emit(code, 'room:state', snapshot);
      return snapshot;
    }

    const player = room.players.get(uid);
    player.connected = false;
    const anyConnected = [...room.players.values()].some((p) => p.connected);
    if (!anyConnected && room.status !== 'completed') {
      this.abortMatch({ matchCode: code, userId: uid, silent: false }).catch(() => {});
    } else {
      this.emit(code, 'room:state', this.sanitizeRoomState(room));
    }
    return this.sanitizeRoomState(room);
  }

  listOpenSquadLobbies() {
    const lobbies = [];
    for (const room of this.rooms.values()) {
      if (room.mode === 'squad' && room.status === 'lobby') {
        const host = room.players.get(room.hostUserId);
        lobbies.push({
          matchCode: room.matchCode,
          difficulty: room.difficulty,
          focusVector: room.focusVector,
          hostCallsign: host?.callsign || 'Unknown',
          playerCount: room.players.size,
          maxPlayers: MODE_CONFIG.squad.maxPlayers,
          createdAt: room.createdAt,
        });
      }
    }
    return lobbies.sort((a, b) => b.createdAt - a.createdAt);
  }

  async startMatch({ matchCode, userId }) {
    const room = this.getRoomOrThrow(matchCode);
    const uid = String(userId);

    if (room.hostUserId !== uid) {
      throw new Error('Only the room host can launch the SOC shift');
    }
    if (room.status !== 'lobby') {
      if (room.status === 'active' && room.currentWave) {
        return {
          room: this.sanitizeRoomState(room),
          wave: this.sanitizeActiveWave(room.currentWave),
        };
      }
      throw new Error('Mission has already started');
    }

    room.status = 'between_waves';
    room.startedAt = Date.now();
    this.emit(room.matchCode, 'room:state', this.sanitizeRoomState(room));

    const wave = await this.launchNextWave(room);
    return {
      room: this.sanitizeRoomState(room),
      wave,
    };
  }

  async launchNextWave(room) {
    if (room.status === 'completed') {
      return null;
    }
    this.clearWaveTimers(room);

    room.currentWaveIndex += 1;
    const waveNumber = room.currentWaveIndex;
    const preferredAttackType =
      room.focusVector ||
      ATTACK_TYPES[(waveNumber - 1 + Math.floor(Math.random() * ATTACK_TYPES.length)) % ATTACK_TYPES.length];

    const scenario = await generateSocWave({
      difficulty: room.difficulty,
      waveNumber,
      usedIds: room.usedIncidentIds,
      preferredAttackType,
    });

    if (room.status === 'completed') {
      return null;
    }

    room.usedIncidentIds.add(scenario.id);
    room.aiSourcesUsed.add(scenario.aiSource);

    const timeLimitMs = MODE_CONFIG[room.mode].waveDurationMs[room.difficulty];
    const startedAt = Date.now();
    const expiresAt = timeLimitMs ? startedAt + timeLimitMs : null;

    room.currentWave = {
      ...scenario,
      waveNumber,
      startedAt,
      expiresAt,
      timeLimitMs,
      resolved: false,
    };
    room.status = 'active';
    room.resolvingWave = false;

    if (timeLimitMs) {
      room.waveTimer = setTimeout(() => {
        this.handleWaveTimeout(room.matchCode, waveNumber).catch((err) => {
          console.error('[GameEngine] Wave timeout error:', err);
        });
      }, timeLimitMs);
    }

    const sanitizedWave = this.sanitizeActiveWave(room.currentWave);
    this.emit(room.matchCode, 'room:state', this.sanitizeRoomState(room));
    this.emit(room.matchCode, 'wave:incoming', sanitizedWave);

    return sanitizedWave;
  }

  async submitWaveAction({ matchCode, userId, waveNumber, actionId }) {
    const room = this.getRoomOrThrow(matchCode);
    const uid = String(userId);
    const player = room.players.get(uid);
    if (!player) {
      throw new Error('Operator is not a member of this mission');
    }
    if (room.status !== 'active' || !room.currentWave || room.resolvingWave) {
      throw new Error('No active wave available for mitigation');
    }
    if (Number(waveNumber) !== room.currentWave.waveNumber) {
      throw new Error('Submitted action does not match the active wave number');
    }
    if (room.currentWave.resolved) {
      throw new Error('This threat wave has already been resolved');
    }

    if (actionId === '__TIMEOUT__' || (room.currentWave.deadlineAt && Date.now() > room.currentWave.deadlineAt)) {
      return this.resolveCurrentWave(room, {
        userId: null,
        selectedActionId: null,
        timedOut: true,
      });
    }

    const validOption = room.currentWave.options.find((opt) => opt.id === actionId);
    if (!validOption) {
      throw new Error('Selected defense action is not valid for this incident');
    }

    return this.resolveCurrentWave(room, {
      userId: uid,
      selectedActionId: actionId,
      timedOut: false,
    });
  }

  async handleWaveTimeout(matchCode, waveNumber) {
    const room = this.rooms.get(matchCode);
    if (
      !room ||
      room.status !== 'active' ||
      !room.currentWave ||
      room.currentWave.waveNumber !== waveNumber ||
      room.currentWave.resolved ||
      room.resolvingWave
    ) {
      return;
    }

    await this.resolveCurrentWave(room, {
      userId: null,
      selectedActionId: null,
      timedOut: true,
    });
  }

  async resolveCurrentWave(room, { userId, selectedActionId, timedOut }) {
    room.resolvingWave = true;
    this.clearWaveTimers(room);

    const wave = room.currentWave;
    wave.resolved = true;
    const now = Date.now();
    const responseTimeMs = timedOut ? null : Math.max(100, now - wave.startedAt);
    const isCorrect = !timedOut && selectedActionId === wave.correctActionId;
    const config = MODE_CONFIG[room.mode];

    const previousIntegrity = room.globalIntegrity;
    const responder = userId ? room.players.get(userId) : null;
    let xpAwarded = 0;

    if (isCorrect) {
      room.wavesCleared += 1;

      if (responseTimeMs !== null && responseTimeMs <= 10000 && room.nodeHealth[wave.targetNode] < 100) {
        room.nodeHealth[wave.targetNode] = Math.min(100, room.nodeHealth[wave.targetNode] + 5);
      }

      if (responder) {
        responder.attemptCount += 1;
        responder.correctCount += 1;
        responder.streak += 1;
        responder.categoryDelta[wave.attackType].encountered += 1;
        responder.categoryDelta[wave.attackType].neutralized += 1;

        if (responder.fastestResponseMs === null || responseTimeMs < responder.fastestResponseMs) {
          responder.fastestResponseMs = responseTimeMs;
        }

        const baseXp = BASE_WAVE_XP[room.difficulty] || 50;
        const speedBonus =
          !timedOut && config.waveDurationMs[room.difficulty] && responseTimeMs < 8000
            ? Math.round(((8000 - responseTimeMs) / 8000) * 30)
            : 0;
        const streakBonus = Math.min(responder.streak, 5) * 10;
        xpAwarded = Math.round((baseXp + speedBonus + streakBonus) * config.xpMultiplier);
        responder.xpEarned += xpAwarded;
      }
    } else {
      const baseDamage = SEVERITY_NODE_DAMAGE[wave.severity] || 25;
      const minFloor = config.breachSafe ? 25 : 0;
      room.nodeHealth[wave.targetNode] = Math.max(
        minFloor,
        room.nodeHealth[wave.targetNode] - baseDamage
      );

      if (responder) {
        responder.attemptCount += 1;
        responder.streak = 0;
        responder.categoryDelta[wave.attackType].encountered += 1;
      } else {
        for (const player of room.players.values()) {
          player.attemptCount += 1;
          player.streak = 0;
          player.categoryDelta[wave.attackType].encountered += 1;
        }
      }
    }

    const computedIntegrity = computeGlobalIntegrity(room.nodeHealth);
    room.globalIntegrity = config.breachSafe ? Math.max(25, computedIntegrity) : computedIntegrity;
    const integrityDelta = room.globalIntegrity - previousIntegrity;

    const waveLog = {
      waveNumber: wave.waveNumber,
      attackType: wave.attackType,
      targetNode: wave.targetNode,
      severity: wave.severity,
      title: wave.title,
      logPayload: wave.logPayload,
      indicators: wave.indicators,
      correctActionId: wave.correctActionId,
      correctActionLabel: wave.correctActionLabel,
      selectedActionId: selectedActionId || null,
      resolvedByUserId: responder ? responder.userId : null,
      resolvedByCallsign: responder ? responder.callsign : null,
      isCorrect,
      integrityDelta,
      xpAwarded,
      responseTimeMs,
      aiExplanation: wave.aiExplanation,
      mitigationTip: wave.mitigationTip,
    };
    room.waveLogs.push(waveLog);

    const offlineNodes = SOC_NODES.filter((node) => room.nodeHealth[node] <= 0).length;
    const isBreached = !config.breachSafe && (room.globalIntegrity <= 0 || offlineNodes >= 2);
    const isLastWave = room.currentWaveIndex >= room.totalWaves;

    room.status = isBreached || isLastWave ? 'completed' : 'between_waves';
    room.resolvingWave = false;

    const resolvedPayload = this.buildWaveResolvedPayload(room, waveLog, {
      timedOut,
      isBreached,
      isLastWave,
    });

    this.emit(room.matchCode, 'room:state', this.sanitizeRoomState(room));
    this.emit(room.matchCode, 'wave:resolved', resolvedPayload);

    if (isBreached) {
      await this.finalizeMatch(room, 'breached');
    } else if (isLastWave) {
      await this.finalizeMatch(room, 'victory');
    } else if (config.autoAdvanceMs) {
      room.advanceTimer = setTimeout(() => {
        if (room.status === 'between_waves') {
          this.launchNextWave(room).catch((err) => {
            console.error('[GameEngine] Auto-advance wave error:', err);
          });
        }
      }, config.autoAdvanceMs);
    }

    return resolvedPayload;
  }

  async advanceWave({ matchCode, userId }) {
    const room = this.getRoomOrThrow(matchCode);
    const uid = String(userId);
    if (!room.players.has(uid)) {
      throw new Error('Operator is not in this room');
    }
    if (room.status !== 'between_waves') {
      return null;
    }
    if (room.mode === 'squad' && room.hostUserId !== uid) {
      throw new Error('Only the squad lead can skip the inter-wave briefing');
    }
    return this.launchNextWave(room);
  }

  requestHint({ matchCode, userId, waveNumber }) {
    const room = this.getRoomOrThrow(matchCode);
    if (!room.players.has(String(userId))) {
      throw new Error('Operator is not in this room');
    }
    const config = MODE_CONFIG[room.mode];
    if (!config.allowHints) {
      throw new Error('Tactical hints are disabled in Solo Operations mode');
    }
    if (room.status !== 'active' || !room.currentWave || room.currentWave.waveNumber !== Number(waveNumber)) {
      throw new Error('No active wave to inspect');
    }

    room.hintsUsed += 1;
    const nodeMeta = SOC_NODE_METADATA[room.currentWave.targetNode];
    const hint = `${room.currentWave.hint} (Target Asset: ${nodeMeta?.name || room.currentWave.targetNode})`;

    const payload = {
      matchCode: room.matchCode,
      waveNumber: room.currentWave.waveNumber,
      hint,
      hintsUsed: room.hintsUsed,
    };
    this.emit(room.matchCode, 'wave:hint_response', payload);
    return payload;
  }

  postSquadChat({ matchCode, userId, message }) {
    const room = this.getRoomOrThrow(matchCode);
    const player = room.players.get(String(userId));
    if (!player) {
      throw new Error('Only room members may transmit squad comms');
    }
    const cleanMessage = String(message || '').trim().slice(0, 280);
    if (!cleanMessage) {
      throw new Error('Message cannot be empty');
    }

    const chatEntry = {
      id: crypto.randomUUID(),
      userId: player.userId,
      callsign: player.callsign,
      avatarCode: player.avatarCode,
      message: cleanMessage,
      timestamp: new Date().toISOString(),
    };
    room.chatMessages.push(chatEntry);
    if (room.chatMessages.length > 50) {
      room.chatMessages.shift();
    }

    this.emit(room.matchCode, 'squad:chat_message', chatEntry);
    return chatEntry;
  }

  async abortMatch({ matchCode, userId }) {
    const room = this.getRoomOrThrow(matchCode);
    if (!room.players.has(String(userId))) {
      throw new Error('Operator is not in this room');
    }
    if (room.status === 'completed') {
      return null;
    }
    this.clearRoomTimers(room);
    room.status = 'completed';

    if (room.waveLogs.length === 0) {
      for (const uid of room.players.keys()) {
        if (this.userActiveRoom.get(uid) === room.matchCode) {
          this.userActiveRoom.delete(uid);
        }
      }
      this.rooms.delete(room.matchCode);
      const abortedEarly = {
        matchCode: room.matchCode,
        outcome: 'aborted',
        persisted: false,
      };
      this.emit(room.matchCode, 'match:ended', abortedEarly);
      return abortedEarly;
    }

    return this.finalizeMatch(room, 'aborted');
  }

  async finalizeMatch(room, outcome) {
    this.clearRoomTimers(room);
    room.status = 'completed';

    const config = MODE_CONFIG[room.mode];
    const durationSeconds = room.startedAt
      ? Math.max(1, Math.round((Date.now() - room.startedAt) / 1000))
      : 0;

    if (outcome === 'victory') {
      const rawVictoryBonus = VICTORY_BONUS_XP[room.difficulty] || 100;
      const bonus = Math.round(rawVictoryBonus * config.xpMultiplier);
      for (const player of room.players.values()) {
        player.xpEarned += bonus;
      }
    }

    const playerStatUpdates = [];
    const matchPlayers = [];

    for (const player of room.players.values()) {
      const accuracy =
        player.attemptCount > 0
          ? Math.round((player.correctCount / player.attemptCount) * 100)
          : 0;

      const result = {
        userId: player.userId,
        username: player.username,
        callsign: player.callsign,
        xpEarned: player.xpEarned,
        correctCount: player.correctCount,
        attemptCount: player.attemptCount,
        accuracy,
        fastestResponseMs: player.fastestResponseMs,
        unlockedBadges: [],
      };

      matchPlayers.push(result);
      playerStatUpdates.push({
        userId: player.userId,
        result,
        categoryDelta: player.categoryDelta,
        endedWithStreak: player.streak,
      });
    }

    const aiSource = room.aiSourcesUsed.has('gemini') ? 'gemini' : 'fallback-curated';

    const matchPayload = {
      matchCode: room.matchCode,
      mode: room.mode,
      difficulty: room.difficulty,
      outcome,
      finalIntegrity: room.globalIntegrity,
      totalWaves: room.totalWaves,
      wavesCleared: room.wavesCleared,
      durationSeconds,
      nodeHealthSnapshot: { ...room.nodeHealth },
      players: matchPlayers,
      waveLogs: room.waveLogs,
      aiSource,
      completedAt: new Date(),
    };

    const [{ matchId, updatedPlayers }, afterActionSummary] = await Promise.all([
      recordCompletedMatch({ matchPayload, playerStatUpdates }),
      generateAfterActionSummary({
        outcome,
        mode: room.mode,
        difficulty: room.difficulty,
        finalIntegrity: room.globalIntegrity,
        waveLogs: room.waveLogs,
      }),
    ]);

    for (const uid of room.players.keys()) {
      if (this.userActiveRoom.get(uid) === room.matchCode) {
        this.userActiveRoom.delete(uid);
      }
    }

    const endedPayload = {
      matchId,
      persisted: true,
      ...matchPayload,
      completedAt: matchPayload.completedAt.toISOString(),
      players: updatedPlayers,
      afterActionSummary,
    };

    room.lastEndedMatch = endedPayload;
    await deleteActiveGameSessionByCode(room.matchCode).catch(() => {});

    this.emit(room.matchCode, 'room:state', this.sanitizeRoomState(room));
    this.emit(room.matchCode, 'match:ended', endedPayload);

    room.cleanupTimer = setTimeout(() => {
      this.rooms.delete(room.matchCode);
    }, 5 * 60 * 1000);

    return endedPayload;
  }

  buildWaveResolvedPayload(room, waveLog, { timedOut = false, isBreached = false, isLastWave = false } = {}) {
    const config = MODE_CONFIG[room.mode];
    return {
      matchCode: room.matchCode,
      ...waveLog,
      timedOut,
      nodeHealth: { ...room.nodeHealth },
      globalIntegrity: room.globalIntegrity,
      wavesCleared: room.wavesCleared,
      totalWaves: room.totalWaves,
      hasNextWave: !isBreached && !isLastWave,
      autoAdvanceMs: !isBreached && !isLastWave ? config.autoAdvanceMs : null,
      players: this.serializePlayers(room),
    };
  }

  getRoomSnapshotForUser(userId) {
    const code = this.userActiveRoom.get(String(userId));
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || room.status === 'completed') return null;

    const latestLog = room.waveLogs[room.waveLogs.length - 1] || null;
    const waveHistory = room.waveLogs.map((log) =>
      this.buildWaveResolvedPayload(room, log, {
        timedOut: !log.selectedActionId,
        isBreached: false,
        isLastWave: log.waveNumber >= room.totalWaves,
      })
    );

    return {
      room: this.sanitizeRoomState(room),
      wave:
        room.status === 'active' && room.currentWave && !room.currentWave.resolved
          ? this.sanitizeActiveWave(room.currentWave)
          : null,
      lastWaveResult:
        room.status === 'between_waves' && latestLog
          ? this.buildWaveResolvedPayload(room, latestLog, {
              timedOut: !latestLog.selectedActionId,
              isBreached: false,
              isLastWave: room.currentWaveIndex >= room.totalWaves,
            })
          : null,
      waveHistory,
      chatMessages: room.chatMessages,
    };
  }

  getRoomOrThrow(matchCode) {
    const code = String(matchCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      throw new Error(`Mission room ${code} not found`);
    }
    return room;
  }

  exportRoomState(room) {
    return {
      matchCode: room.matchCode,
      mode: room.mode,
      difficulty: room.difficulty,
      focusVector: room.focusVector,
      status: room.status,
      hostUserId: room.hostUserId,
      totalWaves: room.totalWaves,
      wavesCleared: room.wavesCleared,
      currentWaveIndex: room.currentWaveIndex,
      nodeHealth: { ...room.nodeHealth },
      globalIntegrity: room.globalIntegrity,
      players: [...room.players.entries()],
      usedIncidentIds: [...room.usedIncidentIds],
      waveLogs: room.waveLogs,
      aiSourcesUsed: [...room.aiSourcesUsed],
      currentWave: room.currentWave,
      startedAt: room.startedAt,
      chatMessages: room.chatMessages,
      hintsUsed: room.hintsUsed,
      createdAt: room.createdAt,
    };
  }

  importRoomState(snapshot) {
    const room = {
      matchCode: snapshot.matchCode,
      mode: snapshot.mode,
      difficulty: snapshot.difficulty,
      focusVector: snapshot.focusVector || null,
      status: snapshot.status,
      hostUserId: snapshot.hostUserId,
      totalWaves: snapshot.totalWaves,
      wavesCleared: snapshot.wavesCleared || 0,
      currentWaveIndex: snapshot.currentWaveIndex || 0,
      nodeHealth: { ...snapshot.nodeHealth },
      globalIntegrity: snapshot.globalIntegrity,
      players: new Map(snapshot.players || []),
      usedIncidentIds: new Set(snapshot.usedIncidentIds || []),
      waveLogs: snapshot.waveLogs || [],
      aiSourcesUsed: new Set(snapshot.aiSourcesUsed || []),
      currentWave: snapshot.currentWave || null,
      resolvingWave: false,
      waveTimer: null,
      advanceTimer: null,
      cleanupTimer: null,
      startedAt: snapshot.startedAt || null,
      chatMessages: snapshot.chatMessages || [],
      hintsUsed: snapshot.hintsUsed || 0,
      createdAt: snapshot.createdAt || Date.now(),
      lastEndedMatch: null,
    };
    this.rooms.set(room.matchCode, room);
    if (room.status !== 'completed') {
      for (const uid of room.players.keys()) {
        this.userActiveRoom.set(String(uid), room.matchCode);
      }
    }
    return room;
  }

  async persistRoom(room) {
    if (!room || room.mode === 'squad' || room.status === 'completed') {
      return;
    }
    await saveActiveGameSession({
      matchCode: room.matchCode,
      userId: room.hostUserId,
      mode: room.mode,
      status: room.status,
      state: this.exportRoomState(room),
    });
  }

  async ensureRoomLoaded(matchCode) {
    const code = String(matchCode || '').trim().toUpperCase();
    if (this.rooms.has(code)) {
      return this.rooms.get(code);
    }
    const stored = await findActiveGameSessionByCode(code);
    if (!stored?.state) {
      throw new Error(`Mission room ${code} not found`);
    }
    return this.importRoomState(stored.state);
  }

  async ensureUserSessionLoaded(userId) {
    const uid = String(userId);
    const activeCode = this.userActiveRoom.get(uid);
    if (activeCode && this.rooms.has(activeCode)) {
      return;
    }
    const stored = await findActiveGameSessionByUser(uid);
    if (stored?.state && stored.status !== 'completed') {
      this.importRoomState(stored.state);
    }
  }

  serializePlayers(room) {
    return [...room.players.values()].map((p) => ({
      userId: p.userId,
      username: p.username,
      callsign: p.callsign,
      avatarCode: p.avatarCode,
      level: p.level,
      rankTitle: p.rankTitle,
      ready: p.ready,
      connected: p.connected,
      xpEarned: p.xpEarned,
      correctCount: p.correctCount,
      attemptCount: p.attemptCount,
      streak: p.streak,
      accuracy: p.attemptCount > 0 ? Math.round((p.correctCount / p.attemptCount) * 100) : 0,
    }));
  }

  sanitizeRoomState(room) {
    return {
      matchCode: room.matchCode,
      mode: room.mode,
      difficulty: room.difficulty,
      focusVector: room.focusVector,
      status: room.status,
      hostUserId: room.hostUserId,
      totalWaves: room.totalWaves,
      wavesCleared: room.wavesCleared,
      currentWaveIndex: room.currentWaveIndex,
      nodeHealth: { ...room.nodeHealth },
      globalIntegrity: room.globalIntegrity,
      allowHints: MODE_CONFIG[room.mode].allowHints,
      breachSafe: MODE_CONFIG[room.mode].breachSafe,
      maxPlayers: MODE_CONFIG[room.mode].maxPlayers,
      players: this.serializePlayers(room),
      chatMessages: room.chatMessages,
    };
  }

  sanitizeActiveWave(wave) {
    return {
      waveNumber: wave.waveNumber,
      attackType: wave.attackType,
      targetNode: wave.targetNode,
      targetNodeMeta: SOC_NODE_METADATA[wave.targetNode],
      severity: wave.severity,
      title: wave.title,
      logPayload: wave.logPayload,
      indicators: wave.indicators,
      options: wave.options,
      timeLimitMs: wave.timeLimitMs,
      startedAt: wave.startedAt,
      expiresAt: wave.expiresAt,
      aiSource: wave.aiSource,
    };
  }

  clearWaveTimers(room) {
    if (room.waveTimer) {
      clearTimeout(room.waveTimer);
      room.waveTimer = null;
    }
    if (room.advanceTimer) {
      clearTimeout(room.advanceTimer);
      room.advanceTimer = null;
    }
  }

  clearRoomTimers(room) {
    this.clearWaveTimers(room);
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  shutdown() {
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.userActiveRoom.clear();
  }
}

export const gameEngine = new SocGameEngine();
