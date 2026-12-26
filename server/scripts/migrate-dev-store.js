import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase, isMongoConnected } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import MatchHistory from '../src/models/MatchHistory.js';
import User from '../src/models/User.js';

async function migrate() {
  const { connected } = await connectDatabase();
  if (!connected || !isMongoConnected()) {
    console.error('MongoDB is not configured or unreachable. Set MONGODB_URI in server/.env first.');
    process.exit(1);
  }

  let store;
  try {
    const raw = await fs.readFile(env.devStorePath, 'utf8');
    store = JSON.parse(raw);
  } catch {
    console.log('No local dev-store.json found. Nothing to migrate.');
    await disconnectDatabase();
    return;
  }

  const idMap = new Map();
  let migratedUsers = 0;
  let migratedMatches = 0;

  for (const localUser of store.users || []) {
    const existing = await User.findOne({
      $or: [
        { email: String(localUser.email || '').toLowerCase() },
        { username: localUser.username },
      ],
    });

    if (existing) {
      idMap.set(String(localUser._id), existing._id);
      continue;
    }

    const created = await User.create({
      username: localUser.username,
      email: localUser.email,
      passwordHash: localUser.passwordHash,
      callsign: localUser.callsign,
      avatarCode: localUser.avatarCode,
      role: localUser.role || 'analyst',
      xp: localUser.xp || 0,
      level: localUser.level || 1,
      rankTitle: localUser.rankTitle || 'Tier-1 Recruit',
      stats: localUser.stats,
      badges: localUser.badges || [],
      lastActiveAt: localUser.lastActiveAt || new Date(),
    });
    idMap.set(String(localUser._id), created._id);
    migratedUsers += 1;
  }

  for (const localMatch of store.matches || []) {
    const exists = await MatchHistory.findOne({ matchCode: localMatch.matchCode });
    if (exists) {
      continue;
    }

    const mappedPlayers = (localMatch.players || [])
      .map((p) => {
        const mappedId = idMap.get(String(p.userId));
        if (!mappedId) return null;
        return { ...p, userId: mappedId };
      })
      .filter(Boolean);

    if (mappedPlayers.length === 0) {
      continue;
    }

    const mappedLogs = (localMatch.waveLogs || []).map((w) => ({
      ...w,
      resolvedByUserId: w.resolvedByUserId
        ? idMap.get(String(w.resolvedByUserId)) || new mongoose.Types.ObjectId()
        : null,
    }));

    await MatchHistory.create({
      matchCode: localMatch.matchCode,
      mode: localMatch.mode,
      difficulty: localMatch.difficulty,
      outcome: localMatch.outcome,
      finalIntegrity: localMatch.finalIntegrity,
      totalWaves: localMatch.totalWaves,
      wavesCleared: localMatch.wavesCleared,
      durationSeconds: localMatch.durationSeconds,
      nodeHealthSnapshot: localMatch.nodeHealthSnapshot,
      players: mappedPlayers,
      waveLogs: mappedLogs,
      aiSource: localMatch.aiSource || 'fallback-curated',
      completedAt: localMatch.completedAt || new Date(),
    });
    migratedMatches += 1;
  }

  console.log(`Migration complete: ${migratedUsers} user(s) and ${migratedMatches} match(es) imported.`);
  await disconnectDatabase();
}

migrate().catch(async (err) => {
  console.error('Migration failed:', err.message);
  await disconnectDatabase();
  process.exit(1);
});
