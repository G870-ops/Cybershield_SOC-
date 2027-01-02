import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { corsOptions } from './config/cors.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { apiLimiter } from './middleware/rateLimit.middleware.js';
import authRoutes from './routes/auth.routes.js';
import cheatsheetsRoutes from './routes/cheatsheets.routes.js';
import healthRoutes from './routes/health.routes.js';
import leaderboardRoutes from './routes/leaderboard.routes.js';
import matchesRoutes from './routes/matches.routes.js';
import socRoutes from './routes/soc.routes.js';

export function createApp({ beforeRoutes } = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(compression());
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: false }));

  if (typeof beforeRoutes === 'function') {
    app.use(beforeRoutes);
  }

  app.use('/api', apiLimiter);

  app.get(['/', '/api'], (_req, res) => {
    res.json({
      success: true,
      service: 'cybershield-soc-api',
      health: '/api/health',
    });
  });

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matchesRoutes);
  app.use('/api/soc', socRoutes);
  app.use('/api/leaderboard', leaderboardRoutes);
  app.use('/api/cheatsheets', cheatsheetsRoutes);

  app.use('/api/{*splat}', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
