import { Router } from 'express';
import { getDatabaseMode } from '../config/database.js';
import { env } from '../config/env.js';
import { isGeminiConfigured } from '../services/geminiService.js';
import { isEmailConfigured } from '../services/mailerService.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'cybershield-soc-api',
      environment: env.nodeEnv,
      database: getDatabaseMode(),
      aiConfigured: isGeminiConfigured(),
      aiModel: env.geminiModel,
      emailOtpConfigured: isEmailConfigured(),
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
