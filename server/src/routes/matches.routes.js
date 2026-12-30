import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { AppError } from '../middleware/error.middleware.js';
import { gameEngine } from '../services/gameEngine.js';
import {
  getMatchByIdOrCode,
  getUserMatchHistory,
} from '../services/persistenceService.js';

const router = Router();

router.use(requireAuth);

router.get('/history', async (req, res) => {
  const userId = req.user.id || req.user._id;
  const result = await getUserMatchHistory(userId, {
    page: req.query.page,
    limit: req.query.limit,
  });

  res.json({
    success: true,
    data: result,
  });
});

router.get('/rooms/active', (_req, res) => {
  const rooms = gameEngine.listOpenSquadLobbies();
  res.json({
    success: true,
    data: { rooms },
  });
});

router.get('/active-session', async (req, res) => {
  const userId = req.user.id || req.user._id;
  await gameEngine.ensureUserSessionLoaded(userId);
  const snapshot = gameEngine.getRoomSnapshotForUser(userId);
  res.json({
    success: true,
    data: { activeSession: snapshot },
  });
});

router.post('/session/start', async (req, res) => {
  const { mode = 'solo', difficulty = 'Beginner', focusVector = null } = req.body || {};
  if (mode === 'squad') {
    throw new AppError(
      'Squad Co-Op requires a live WebSocket server. Use Solo Ops or Zen Practice here.',
      400,
      'SQUAD_REQUIRES_WEBSOCKET'
    );
  }
  const userId = req.user.id || req.user._id;
  const created = gameEngine.createRoom({
    user: req.user,
    mode,
    difficulty,
    focusVector,
  });
  const { wave } = await gameEngine.startMatch({
    matchCode: created.matchCode,
    userId,
  });
  const room = gameEngine.getRoomOrThrow(created.matchCode);
  gameEngine.clearWaveTimers(room);
  await gameEngine.persistRoom(room);

  res.status(201).json({
    success: true,
    data: {
      room: gameEngine.sanitizeRoomState(room),
      wave,
    },
  });
});

router.post('/session/:matchCode/submit', async (req, res) => {
  const userId = req.user.id || req.user._id;
  const { matchCode } = req.params;
  const { actionId } = req.body || {};

  const room = await gameEngine.ensureRoomLoaded(matchCode);
  if (!room.currentWave) {
    throw new AppError('No active wave available for mitigation', 400, 'NO_ACTIVE_WAVE');
  }

  const resolution = await gameEngine.submitWaveAction({
    matchCode: room.matchCode,
    userId,
    waveNumber: room.currentWave.waveNumber,
    actionId,
  });

  gameEngine.clearWaveTimers(room);
  if (room.status !== 'completed') {
    await gameEngine.persistRoom(room);
  }

  res.json({
    success: true,
    data: {
      room: gameEngine.sanitizeRoomState(room),
      resolution,
      match: room.lastEndedMatch || null,
    },
  });
});

router.post('/session/:matchCode/hint', async (req, res) => {
  const userId = req.user.id || req.user._id;
  const { matchCode } = req.params;
  const room = await gameEngine.ensureRoomLoaded(matchCode);
  if (!room.currentWave) {
    throw new AppError('No active wave to inspect', 400, 'NO_ACTIVE_WAVE');
  }

  const result = gameEngine.requestHint({
    matchCode: room.matchCode,
    userId,
    waveNumber: req.body?.waveNumber || room.currentWave.waveNumber,
  });
  await gameEngine.persistRoom(room);

  res.json({
    success: true,
    data: result,
  });
});

router.post('/session/:matchCode/advance', async (req, res) => {
  const userId = req.user.id || req.user._id;
  const { matchCode } = req.params;
  const room = await gameEngine.ensureRoomLoaded(matchCode);

  const wave = await gameEngine.advanceWave({
    matchCode: room.matchCode,
    userId,
  });
  gameEngine.clearWaveTimers(room);
  await gameEngine.persistRoom(room);

  res.json({
    success: true,
    data: {
      room: gameEngine.sanitizeRoomState(room),
      wave,
    },
  });
});

router.post('/session/:matchCode/abort', async (req, res) => {
  const userId = req.user.id || req.user._id;
  const { matchCode } = req.params;
  const room = await gameEngine.ensureRoomLoaded(matchCode);
  const match = await gameEngine.abortMatch({
    matchCode: room.matchCode,
    userId,
  });

  res.json({
    success: true,
    data: { match },
  });
});

router.get('/:idOrCode', async (req, res) => {
  const userId = req.user.id || req.user._id;
  const match = await getMatchByIdOrCode(
    req.params.idOrCode,
    userId,
    req.user.role || 'analyst'
  );

  res.json({
    success: true,
    data: { match },
  });
});

export default router;
