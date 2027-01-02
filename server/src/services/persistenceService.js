import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isMongoConnected } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error.middleware.js';
import MatchHistory, { ATTACK_TYPES } from '../models/MatchHistory.js';
import ActiveGameSession from '../models/ActiveGameSession.js';
import OtpChallenge from '../models/OtpChallenge.js';
import User, { AVATAR_CODES, calculateRankFromXp } from '../models/User.js';
import { evaluateNewBadges } from './badgeService.js';

let devStoreCache = null;

function createEmptyStats() {
  return {
    missionsPlayed: 0,
    missionsWon: 0,
    totalThreatsNeutralized: 0,
    totalThreatsAttempted: 0,
    bestAccuracy: 0,
    currentStreak: 0,
    bestStreak: 0,
    categoryStats: {
      Phishing: { encountered: 0, neutralized: 0 },
      SQLi: { encountered: 0, neutralized: 0 },
      XSS: { encountered: 0, neutralized: 0 },
      DDoS: { encountered: 0, neutralized: 0 },
      BruteForce: { encountered: 0, neutralized: 0 },
    },
  };
}

async function loadDevStore() {
  if (devStoreCache) {
    return devStoreCache;
  }
  if (env.isTest) {
    devStoreCache = { users: [], matches: [], otpChallenges: [] };
    return devStoreCache;
  }
  try {
    const raw = await fs.readFile(env.devStorePath, 'utf8');
    const parsed = JSON.parse(raw);
    devStoreCache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      otpChallenges: Array.isArray(parsed.otpChallenges) ? parsed.otpChallenges : [],
    };
  } catch {
    devStoreCache = { users: [], matches: [], otpChallenges: [] };
  }
  return devStoreCache;
}

async function saveDevStore() {
  if (env.isTest || !devStoreCache) {
    return;
  }
  await fs.mkdir(path.dirname(env.devStorePath), { recursive: true });
  await fs.writeFile(env.devStorePath, JSON.stringify(devStoreCache, null, 2), 'utf8');
}

export function resetDevStoreForTests() {
  devStoreCache = { users: [], matches: [], otpChallenges: [] };
}

function formatLocalUser(doc) {
  const toPublicProfile = () => ({
    id: doc._id,
    username: doc.username,
    callsign: doc.callsign || doc.username,
    avatarCode: doc.avatarCode,
    xp: doc.xp,
    level: doc.level,
    rankTitle: doc.rankTitle,
    stats: doc.stats,
    badges: doc.badges,
    lastActiveAt: doc.lastActiveAt,
  });

  const toAuthProfile = () => ({
    ...toPublicProfile(),
    email: doc.email,
    emailVerified: doc.emailVerified !== false,
    role: doc.role,
    createdAt: doc.createdAt,
  });

  return {
    ...doc,
    id: doc._id,
    toPublicProfile,
    toAuthProfile,
  };
}

export function validateUserRegistrationInput({ username, email, password, callsign, avatarCode }) {
  const cleanUsername = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');
  const cleanCallsign = String(callsign || cleanUsername).trim();
  const cleanAvatar = avatarCode && AVATAR_CODES.includes(avatarCode) ? avatarCode : 'CYBER_SENTINEL';

  if (cleanUsername.length < 3 || cleanUsername.length > 24 || !/^[a-zA-Z0-9_-]+$/.test(cleanUsername)) {
    throw new AppError(
      'Username must be 3-24 characters using letters, numbers, _ or -',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please provide a valid email address', 400, 'VALIDATION_ERROR');
  }
  if (cleanPassword.length < 8) {
    throw new AppError('Password must be at least 8 characters long', 400, 'VALIDATION_ERROR');
  }
  if (cleanCallsign.length > 28) {
    throw new AppError('Callsign cannot exceed 28 characters', 400, 'VALIDATION_ERROR');
  }

  return {
    username: cleanUsername,
    email: cleanEmail,
    password: cleanPassword,
    callsign: cleanCallsign || cleanUsername,
    avatarCode: cleanAvatar,
  };
}

export async function registerUser(input) {
  const payload = validateUserRegistrationInput(input);

  if (isMongoConnected()) {
    const user = await User.create({
      username: payload.username,
      email: payload.email,
      passwordHash: payload.password,
      callsign: payload.callsign,
      avatarCode: payload.avatarCode,
    });
    return user;
  }

  const store = await loadDevStore();
  const usernameLower = payload.username.toLowerCase();
  const duplicate = store.users.find(
    (u) => u.username.toLowerCase() === usernameLower || u.email === payload.email
  );
  if (duplicate) {
    const field = duplicate.email === payload.email ? 'email' : 'username';
    throw new AppError(`An operator with this ${field} already exists`, 409, 'DUPLICATE_KEY');
  }

  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(payload.password, salt);
  const now = new Date().toISOString();
  const { level, rankTitle } = calculateRankFromXp(0);

  const newUser = {
    _id: crypto.randomBytes(12).toString('hex'),
    username: payload.username,
    email: payload.email,
    passwordHash,
    callsign: payload.callsign,
    avatarCode: payload.avatarCode,
    role: 'analyst',
    xp: 0,
    level,
    rankTitle,
    stats: createEmptyStats(),
    badges: [],
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  };

  store.users.push(newUser);
  await saveDevStore();
  return formatLocalUser(newUser);
}

export async function authenticateUser({ identifier, password }) {
  const cleanIdentifier = String(identifier || '').trim();
  const cleanPassword = String(password || '');

  if (!cleanIdentifier || !cleanPassword) {
    throw new AppError('Operator email/username and password are required', 400, 'VALIDATION_ERROR');
  }

  if (isMongoConnected()) {
    const query = cleanIdentifier.includes('@')
      ? { email: cleanIdentifier.toLowerCase() }
      : { username: cleanIdentifier };
    const user = await User.findOne(query).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid operator credentials', 401, 'INVALID_CREDENTIALS');
    }
    const matches = await user.comparePassword(cleanPassword);
    if (!matches) {
      throw new AppError('Invalid operator credentials', 401, 'INVALID_CREDENTIALS');
    }
    user.lastActiveAt = new Date();
    await user.save();
    return user;
  }

  const store = await loadDevStore();
  const lower = cleanIdentifier.toLowerCase();
  const found = store.users.find(
    (u) => u.email === lower || u.username.toLowerCase() === lower
  );
  if (!found) {
    throw new AppError('Invalid operator credentials', 401, 'INVALID_CREDENTIALS');
  }
  const matches = await bcrypt.compare(cleanPassword, found.passwordHash);
  if (!matches) {
    throw new AppError('Invalid operator credentials', 401, 'INVALID_CREDENTIALS');
  }
  found.lastActiveAt = new Date().toISOString();
  await saveDevStore();
  return formatLocalUser(found);
}

export async function ensureDemoAnalystUser() {
  const demoEmail = 'demo.analyst@cybershield.soc';
  const demoUsername = 'demo_soc_analyst';

  if (isMongoConnected()) {
    let user = await User.findOne({
      $or: [{ username: demoUsername }, { email: demoEmail }],
    });
    if (!user) {
      const randomPass = crypto.randomBytes(24).toString('hex');
      user = await User.create({
        username: demoUsername,
        email: demoEmail,
        passwordHash: randomPass,
        callsign: 'Demo Analyst',
        avatarCode: 'CYBER_SENTINEL',
        role: 'analyst',
      });
    } else {
      user.lastActiveAt = new Date();
      await user.save();
    }
    return user;
  }

  const store = await loadDevStore();
  let found = store.users.find(
    (u) => u.username === demoUsername || u.email === demoEmail
  );
  if (!found) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), salt);
    const now = new Date().toISOString();
    const { level, rankTitle } = calculateRankFromXp(0);
    found = {
      _id: crypto.randomBytes(12).toString('hex'),
      username: demoUsername,
      email: demoEmail,
      passwordHash,
      callsign: 'Demo Analyst',
      avatarCode: 'CYBER_SENTINEL',
      role: 'analyst',
      xp: 0,
      level,
      rankTitle,
      stats: createEmptyStats(),
      badges: [],
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(found);
    await saveDevStore();
  }
  return formatLocalUser(found);
}

export async function findUserById(userId) {
  if (!userId) {
    return null;
  }
  if (isMongoConnected()) {
    try {
      return await User.findById(userId);
    } catch {
      return null;
    }
  }
  const store = await loadDevStore();
  const found = store.users.find((u) => String(u._id) === String(userId));
  return found ? formatLocalUser(found) : null;
}

export async function updateUserProfile(userId, { callsign, avatarCode }) {
  const updates = {};
  if (callsign !== undefined) {
    const clean = String(callsign).trim();
    if (!clean || clean.length > 28) {
      throw new AppError('Callsign must be between 1 and 28 characters', 400, 'VALIDATION_ERROR');
    }
    updates.callsign = clean;
  }
  if (avatarCode !== undefined) {
    if (!AVATAR_CODES.includes(avatarCode)) {
      throw new AppError('Invalid avatar code selected', 400, 'VALIDATION_ERROR');
    }
    updates.avatarCode = avatarCode;
  }

  if (isMongoConnected()) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('Operator not found', 404, 'USER_NOT_FOUND');
    }
    Object.assign(user, updates);
    user.lastActiveAt = new Date();
    await user.save();
    return user;
  }

  const store = await loadDevStore();
  const found = store.users.find((u) => String(u._id) === String(userId));
  if (!found) {
    throw new AppError('Operator not found', 404, 'USER_NOT_FOUND');
  }
  Object.assign(found, updates, {
    lastActiveAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await saveDevStore();
  return formatLocalUser(found);
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const current = String(currentPassword || '');
  const next = String(newPassword || '');

  if (!current || next.length < 8) {
    throw new AppError(
      'Current password and a new password of at least 8 characters are required',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (current === next) {
    throw new AppError('New password must differ from current password', 400, 'VALIDATION_ERROR');
  }

  if (isMongoConnected()) {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError('Operator not found', 404, 'USER_NOT_FOUND');
    }
    const matches = await user.comparePassword(current);
    if (!matches) {
      throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
    }
    user.passwordHash = next;
    await user.save();
    return user;
  }

  const store = await loadDevStore();
  const found = store.users.find((u) => String(u._id) === String(userId));
  if (!found) {
    throw new AppError('Operator not found', 404, 'USER_NOT_FOUND');
  }
  const matches = await bcrypt.compare(current, found.passwordHash);
  if (!matches) {
    throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
  }
  const salt = await bcrypt.genSalt(12);
  found.passwordHash = await bcrypt.hash(next, salt);
  found.updatedAt = new Date().toISOString();
  await saveDevStore();
  return formatLocalUser(found);
}

function applyPlayerMatchStats({ userDoc, playerResult, outcome, mode, difficulty, finalIntegrity, categoryDelta, endedWithStreak }) {
  if (!userDoc.stats) {
    userDoc.stats = createEmptyStats();
  }
  const stats = userDoc.stats;
  stats.missionsPlayed = (stats.missionsPlayed || 0) + 1;
  if (outcome === 'victory') {
    stats.missionsWon = (stats.missionsWon || 0) + 1;
  }
  stats.totalThreatsNeutralized = (stats.totalThreatsNeutralized || 0) + (playerResult.correctCount || 0);
  stats.totalThreatsAttempted = (stats.totalThreatsAttempted || 0) + (playerResult.attemptCount || 0);

  if (mode !== 'zen' && (playerResult.accuracy || 0) > (stats.bestAccuracy || 0)) {
    stats.bestAccuracy = playerResult.accuracy;
  }

  const nextStreak = endedWithStreak;
  stats.currentStreak = nextStreak;
  if (nextStreak > (stats.bestStreak || 0)) {
    stats.bestStreak = nextStreak;
  }

  if (!stats.categoryStats) {
    stats.categoryStats = createEmptyStats().categoryStats;
  }
  for (const type of ATTACK_TYPES) {
    const delta = categoryDelta?.[type];
    if (!delta) continue;
    if (!stats.categoryStats[type]) {
      stats.categoryStats[type] = { encountered: 0, neutralized: 0 };
    }
    stats.categoryStats[type].encountered += delta.encountered || 0;
    stats.categoryStats[type].neutralized += delta.neutralized || 0;
  }

  userDoc.xp = (userDoc.xp || 0) + (playerResult.xpEarned || 0);
  const { level, rankTitle } = calculateRankFromXp(userDoc.xp);
  userDoc.level = level;
  userDoc.rankTitle = rankTitle;
  userDoc.lastActiveAt = new Date();

  const newBadges = evaluateNewBadges({
    user: userDoc,
    matchOutcome: outcome,
    mode,
    difficulty,
    finalIntegrity,
    playerResult,
  });

  if (newBadges.length > 0) {
    if (!Array.isArray(userDoc.badges)) {
      userDoc.badges = [];
    }
    userDoc.badges.push(...newBadges);
  }

  return newBadges;
}

export async function recordCompletedMatch({ matchPayload, playerStatUpdates }) {
  const updatedPlayersSummary = [];

  if (isMongoConnected()) {
    for (const pUpdate of playerStatUpdates) {
      const user = await User.findById(pUpdate.userId);
      if (!user) continue;

      const newBadges = applyPlayerMatchStats({
        userDoc: user,
        playerResult: pUpdate.result,
        outcome: matchPayload.outcome,
        mode: matchPayload.mode,
        difficulty: matchPayload.difficulty,
        finalIntegrity: matchPayload.finalIntegrity,
        categoryDelta: pUpdate.categoryDelta,
        endedWithStreak: pUpdate.endedWithStreak,
      });

      user.markModified('stats');
      await user.save();

      const matchPlayerEntry = matchPayload.players.find(
        (p) => String(p.userId) === String(pUpdate.userId)
      );
      if (matchPlayerEntry) {
        matchPlayerEntry.unlockedBadges = newBadges.map((b) => b.badgeId);
      }

      updatedPlayersSummary.push({
        userId: String(user._id),
        username: user.username,
        callsign: user.callsign,
        avatarCode: user.avatarCode,
        xp: user.xp,
        level: user.level,
        rankTitle: user.rankTitle,
        xpEarned: pUpdate.result.xpEarned,
        correctCount: pUpdate.result.correctCount,
        attemptCount: pUpdate.result.attemptCount,
        accuracy: pUpdate.result.accuracy,
        fastestResponseMs: pUpdate.result.fastestResponseMs,
        unlockedBadges: newBadges,
      });
    }

    const savedMatch = await MatchHistory.create(matchPayload);
    return {
      matchId: String(savedMatch._id),
      matchDoc: savedMatch.toObject(),
      updatedPlayers: updatedPlayersSummary,
    };
  }

  const store = await loadDevStore();
  for (const pUpdate of playerStatUpdates) {
    const userDoc = store.users.find((u) => String(u._id) === String(pUpdate.userId));
    if (!userDoc) continue;

    const newBadges = applyPlayerMatchStats({
      userDoc,
      playerResult: pUpdate.result,
      outcome: matchPayload.outcome,
      mode: matchPayload.mode,
      difficulty: matchPayload.difficulty,
      finalIntegrity: matchPayload.finalIntegrity,
      categoryDelta: pUpdate.categoryDelta,
      endedWithStreak: pUpdate.endedWithStreak,
    });
    userDoc.lastActiveAt = new Date().toISOString();
    userDoc.updatedAt = new Date().toISOString();

    const matchPlayerEntry = matchPayload.players.find(
      (p) => String(p.userId) === String(pUpdate.userId)
    );
    if (matchPlayerEntry) {
      matchPlayerEntry.unlockedBadges = newBadges.map((b) => b.badgeId);
    }

    updatedPlayersSummary.push({
      userId: String(userDoc._id),
      username: userDoc.username,
      callsign: userDoc.callsign,
      avatarCode: userDoc.avatarCode,
      xp: userDoc.xp,
      level: userDoc.level,
      rankTitle: userDoc.rankTitle,
      xpEarned: pUpdate.result.xpEarned,
      correctCount: pUpdate.result.correctCount,
      attemptCount: pUpdate.result.attemptCount,
      accuracy: pUpdate.result.accuracy,
      fastestResponseMs: pUpdate.result.fastestResponseMs,
      unlockedBadges: newBadges,
    });
  }

  const savedMatch = {
    _id: crypto.randomBytes(12).toString('hex'),
    ...matchPayload,
    completedAt: (matchPayload.completedAt || new Date()).toISOString(),
    createdAt: new Date().toISOString(),
  };
  store.matches.unshift(savedMatch);
  await saveDevStore();

  return {
    matchId: savedMatch._id,
    matchDoc: savedMatch,
    updatedPlayers: updatedPlayersSummary,
  };
}

export async function getLeaderboard({ limit = 25, requesterId = null } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);

  if (isMongoConnected()) {
    const users = await User.find({})
      .sort({ xp: -1, 'stats.bestAccuracy': -1, createdAt: 1 })
      .limit(safeLimit)
      .lean();

    const entries = users.map((u, idx) => ({
      rank: idx + 1,
      id: String(u._id),
      username: u.username,
      callsign: u.callsign || u.username,
      avatarCode: u.avatarCode,
      xp: u.xp,
      level: u.level,
      rankTitle: u.rankTitle,
      missionsPlayed: u.stats?.missionsPlayed || 0,
      missionsWon: u.stats?.missionsWon || 0,
      bestAccuracy: u.stats?.bestAccuracy || 0,
      bestStreak: u.stats?.bestStreak || 0,
      badgesCount: (u.badges || []).length,
    }));

    let currentUserRank = null;
    if (requesterId) {
      const idx = entries.findIndex((e) => e.id === String(requesterId));
      if (idx !== -1) {
        currentUserRank = entries[idx].rank;
      } else {
        const me = await User.findById(requesterId).lean();
        if (me) {
          const aheadCount = await User.countDocuments({
            $or: [
              { xp: { $gt: me.xp } },
              { xp: me.xp, 'stats.bestAccuracy': { $gt: me.stats?.bestAccuracy || 0 } },
            ],
          });
          currentUserRank = aheadCount + 1;
        }
      }
    }

    return { entries, currentUserRank };
  }

  const store = await loadDevStore();
  const sorted = [...store.users].sort((a, b) => {
    if ((b.xp || 0) !== (a.xp || 0)) return (b.xp || 0) - (a.xp || 0);
    return (b.stats?.bestAccuracy || 0) - (a.stats?.bestAccuracy || 0);
  });

  const entries = sorted.slice(0, safeLimit).map((u, idx) => ({
    rank: idx + 1,
    id: String(u._id),
    username: u.username,
    callsign: u.callsign || u.username,
    avatarCode: u.avatarCode,
    xp: u.xp || 0,
    level: u.level || 1,
    rankTitle: u.rankTitle || 'Tier-1 Recruit',
    missionsPlayed: u.stats?.missionsPlayed || 0,
    missionsWon: u.stats?.missionsWon || 0,
    bestAccuracy: u.stats?.bestAccuracy || 0,
    bestStreak: u.stats?.bestStreak || 0,
    badgesCount: (u.badges || []).length,
  }));

  const currentUserRank = requesterId
    ? (() => {
        const idx = sorted.findIndex((u) => String(u._id) === String(requesterId));
        return idx === -1 ? null : idx + 1;
      })()
    : null;

  return { entries, currentUserRank };
}

export async function getUserMatchHistory(userId, { page = 1, limit = 15 } = {}) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 50);
  const skip = (safePage - 1) * safeLimit;

  if (isMongoConnected()) {
    const [items, total] = await Promise.all([
      MatchHistory.find({ 'players.userId': userId })
        .sort({ completedAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      MatchHistory.countDocuments({ 'players.userId': userId }),
    ]);

    return {
      items: items.map((m) => ({ ...m, id: String(m._id) })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(Math.ceil(total / safeLimit), 1),
      },
    };
  }

  const store = await loadDevStore();
  const filtered = store.matches.filter((m) =>
    (m.players || []).some((p) => String(p.userId) === String(userId))
  );
  const total = filtered.length;
  const paged = filtered.slice(skip, skip + safeLimit);

  return {
    items: paged.map((m) => ({ ...m, id: String(m._id) })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function getMatchByIdOrCode(idOrCode, requesterId, requesterRole = 'analyst') {
  const needle = String(idOrCode || '').trim();
  if (!needle) {
    throw new AppError('Match identifier is required', 400, 'VALIDATION_ERROR');
  }

  let match = null;
  if (isMongoConnected()) {
    if (/^[a-f0-9]{24}$/i.test(needle)) {
      match = await MatchHistory.findById(needle).lean();
    }
    if (!match) {
      match = await MatchHistory.findOne({ matchCode: needle.toUpperCase() })
        .sort({ completedAt: -1 })
        .lean();
    }
  } else {
    const store = await loadDevStore();
    match =
      store.matches.find((m) => String(m._id) === needle) ||
      store.matches.find((m) => m.matchCode === needle.toUpperCase());
  }

  if (!match) {
    throw new AppError('Mission debrief record not found', 404, 'MATCH_NOT_FOUND');
  }

  const isParticipant = (match.players || []).some(
    (p) => String(p.userId) === String(requesterId)
  );
  if (!isParticipant && requesterRole !== 'admin') {
    throw new AppError('Access denied to another squad’s mission debrief', 403, 'FORBIDDEN');
  }

  return { ...match, id: String(match._id) };
}

export async function assertRegistrationAvailable({ username, email }) {
  if (isMongoConnected()) {
    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username }],
    }).lean();
    if (existing) {
      const field = existing.email === email.toLowerCase() ? 'email' : 'username';
      throw new AppError(`An operator with this ${field} already exists`, 409, 'DUPLICATE_KEY');
    }
    return;
  }

  const store = await loadDevStore();
  const usernameLower = username.toLowerCase();
  const duplicate = store.users.find(
    (u) => u.username.toLowerCase() === usernameLower || u.email === email.toLowerCase()
  );
  if (duplicate) {
    const field = duplicate.email === email.toLowerCase() ? 'email' : 'username';
    throw new AppError(`An operator with this ${field} already exists`, 409, 'DUPLICATE_KEY');
  }
}

export async function createVerifiedUserFromPending(pendingUser) {
  if (isMongoConnected()) {
    return User.create({
      username: pendingUser.username,
      email: pendingUser.email,
      passwordHash: pendingUser.passwordHash,
      callsign: pendingUser.callsign,
      avatarCode: pendingUser.avatarCode,
      emailVerified: true,
    });
  }

  const store = await loadDevStore();
  const usernameLower = pendingUser.username.toLowerCase();
  const duplicate = store.users.find(
    (u) => u.username.toLowerCase() === usernameLower || u.email === pendingUser.email.toLowerCase()
  );
  if (duplicate) {
    const field = duplicate.email === pendingUser.email.toLowerCase() ? 'email' : 'username';
    throw new AppError(`An operator with this ${field} already exists`, 409, 'DUPLICATE_KEY');
  }

  const now = new Date().toISOString();
  const { level, rankTitle } = calculateRankFromXp(0);
  const newUser = {
    _id: crypto.randomBytes(12).toString('hex'),
    username: pendingUser.username,
    email: pendingUser.email.toLowerCase(),
    passwordHash: pendingUser.passwordHash,
    callsign: pendingUser.callsign,
    avatarCode: pendingUser.avatarCode || 'CYBER_SENTINEL',
    role: 'analyst',
    emailVerified: true,
    xp: 0,
    level,
    rankTitle,
    stats: createEmptyStats(),
    badges: [],
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  };

  store.users.push(newUser);
  await saveDevStore();
  return formatLocalUser(newUser);
}

export async function findUserByEmailOrUsername(identifier) {
  const clean = String(identifier || '').trim();
  if (!clean) {
    return null;
  }

  if (isMongoConnected()) {
    const query = clean.includes('@') ? { email: clean.toLowerCase() } : { username: clean };
    return User.findOne(query);
  }

  const store = await loadDevStore();
  const lower = clean.toLowerCase();
  const found = store.users.find((u) => u.email === lower || u.username.toLowerCase() === lower);
  return found ? formatLocalUser(found) : null;
}

export async function setUserPasswordById(userId, newPassword) {
  const next = String(newPassword || '');
  if (next.length < 8) {
    throw new AppError('New password must be at least 8 characters long', 400, 'VALIDATION_ERROR');
  }

  if (isMongoConnected()) {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError('Operator not found', 404, 'USER_NOT_FOUND');
    }
    user.passwordHash = next;
    user.lastActiveAt = new Date();
    await user.save();
    return user;
  }

  const store = await loadDevStore();
  const found = store.users.find((u) => String(u._id) === String(userId));
  if (!found) {
    throw new AppError('Operator not found', 404, 'USER_NOT_FOUND');
  }
  const salt = await bcrypt.genSalt(12);
  found.passwordHash = await bcrypt.hash(next, salt);
  found.lastActiveAt = new Date().toISOString();
  found.updatedAt = new Date().toISOString();
  await saveDevStore();
  return formatLocalUser(found);
}

export async function markUserLastActive(userId) {
  if (isMongoConnected()) {
    const user = await User.findById(userId);
    if (!user) return null;
    user.lastActiveAt = new Date();
    await user.save();
    return user;
  }

  const store = await loadDevStore();
  const found = store.users.find((u) => String(u._id) === String(userId));
  if (!found) return null;
  found.lastActiveAt = new Date().toISOString();
  await saveDevStore();
  return formatLocalUser(found);
}

export async function createOtpChallengeRecord(doc) {
  if (isMongoConnected()) {
    await OtpChallenge.deleteMany({ email: doc.email.toLowerCase(), purpose: doc.purpose });
    return (await OtpChallenge.create(doc)).toObject();
  }

  const store = await loadDevStore();
  store.otpChallenges = (store.otpChallenges || []).filter(
    (c) => !(c.email === doc.email.toLowerCase() && c.purpose === doc.purpose)
  );
  const record = {
    ...doc,
    email: doc.email.toLowerCase(),
    attempts: doc.attempts || 0,
    resendCount: doc.resendCount || 0,
    lastSentAt: doc.lastSentAt instanceof Date ? doc.lastSentAt.toISOString() : doc.lastSentAt,
    expiresAt: doc.expiresAt instanceof Date ? doc.expiresAt.toISOString() : doc.expiresAt,
  };
  store.otpChallenges.push(record);
  await saveDevStore();
  return record;
}

export async function findOtpChallengeRecord(challengeId) {
  const cleanId = String(challengeId || '').trim();
  if (!cleanId) return null;

  if (isMongoConnected()) {
    return OtpChallenge.findOne({ challengeId: cleanId }).lean();
  }

  const store = await loadDevStore();
  return (store.otpChallenges || []).find((c) => c.challengeId === cleanId) || null;
}

export async function updateOtpChallengeRecord(challengeId, updates) {
  if (isMongoConnected()) {
    return OtpChallenge.findOneAndUpdate(
      { challengeId },
      { $set: updates },
      { new: true }
    ).lean();
  }

  const store = await loadDevStore();
  const item = (store.otpChallenges || []).find((c) => c.challengeId === challengeId);
  if (!item) return null;
  for (const [key, val] of Object.entries(updates)) {
    item[key] = val instanceof Date ? val.toISOString() : val;
  }
  await saveDevStore();
  return item;
}

export async function deleteOtpChallengeRecord(challengeId) {
  if (isMongoConnected()) {
    await OtpChallenge.deleteOne({ challengeId });
    return;
  }

  const store = await loadDevStore();
  store.otpChallenges = (store.otpChallenges || []).filter((c) => c.challengeId !== challengeId);
  await saveDevStore();
}

export async function saveActiveGameSession({ matchCode, userId, mode, status, state }) {
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const cleanCode = String(matchCode).trim().toUpperCase();
  const cleanUserId = String(userId);

  if (isMongoConnected()) {
    await ActiveGameSession.findOneAndUpdate(
      { matchCode: cleanCode },
      {
        $set: {
          matchCode: cleanCode,
          userId: cleanUserId,
          mode,
          status,
          state,
          expiresAt,
        },
      },
      { upsert: true, new: true }
    );
    return;
  }

  const store = await loadDevStore();
  if (!Array.isArray(store.activeSessions)) {
    store.activeSessions = [];
  }
  store.activeSessions = store.activeSessions.filter((s) => s.matchCode !== cleanCode);
  store.activeSessions.push({
    matchCode: cleanCode,
    userId: cleanUserId,
    mode,
    status,
    state,
    expiresAt: expiresAt.toISOString(),
  });
  await saveDevStore();
}

export async function findActiveGameSessionByCode(matchCode) {
  const cleanCode = String(matchCode || '').trim().toUpperCase();
  if (!cleanCode) return null;

  if (isMongoConnected()) {
    return ActiveGameSession.findOne({ matchCode: cleanCode }).lean();
  }

  const store = await loadDevStore();
  return (store.activeSessions || []).find((s) => s.matchCode === cleanCode) || null;
}

export async function findActiveGameSessionByUser(userId) {
  const cleanUserId = String(userId || '');
  if (!cleanUserId) return null;

  if (isMongoConnected()) {
    return ActiveGameSession.findOne({ userId: cleanUserId }).sort({ updatedAt: -1 }).lean();
  }

  const store = await loadDevStore();
  const matches = (store.activeSessions || []).filter((s) => s.userId === cleanUserId);
  return matches.length > 0 ? matches[matches.length - 1] : null;
}

export async function deleteActiveGameSessionByCode(matchCode) {
  const cleanCode = String(matchCode || '').trim().toUpperCase();
  if (!cleanCode) return;

  if (isMongoConnected()) {
    await ActiveGameSession.deleteOne({ matchCode: cleanCode });
    return;
  }

  const store = await loadDevStore();
  if (Array.isArray(store.activeSessions)) {
    store.activeSessions = store.activeSessions.filter((s) => s.matchCode !== cleanCode);
    await saveDevStore();
  }
}
