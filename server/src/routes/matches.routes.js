import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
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

router.get('/active-session', (req, res) => {
  const userId = req.user.id || req.user._id;
  const snapshot = gameEngine.getRoomSnapshotForUser(userId);
  res.json({
    success: true,
    data: { activeSession: snapshot },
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
