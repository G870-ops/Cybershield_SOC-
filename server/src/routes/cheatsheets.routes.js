import { Router } from 'express';
import { RANK_TITLES } from '../models/User.js';
import { BADGE_CATALOG } from '../services/badgeService.js';
import {
  CHEATSHEET_CATALOG,
  DEFENSE_ACTIONS,
  SOC_NODE_METADATA,
} from '../services/curatedIncidents.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      cheatsheets: CHEATSHEET_CATALOG,
      socNodes: Object.values(SOC_NODE_METADATA),
      playbooks: Object.values(DEFENSE_ACTIONS),
      ranks: RANK_TITLES,
      badges: Object.values(BADGE_CATALOG),
    },
  });
});

export default router;
