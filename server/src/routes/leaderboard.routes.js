import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.middleware.js';
import { getLeaderboard } from '../services/persistenceService.js';

const router = Router();

router.get('/', optionalAuth, async (req, res) => {
  const requesterId = req.user ? req.user.id || req.user._id : null;
  const data = await getLeaderboard({
    limit: req.query.limit,
    requesterId,
  });

  res.json({
    success: true,
    data,
  });
});

export default router;
