import { env } from './env.js';

export function isOriginAllowed(origin) {
  if (!origin) {
    return true;
  }
  for (const allowed of env.allowedOrigins) {
    if (allowed === origin) {
      return true;
    }
    if (allowed.includes('*')) {
      const escaped = allowed
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\\\*/g, '[^.]+');
      if (new RegExp(`^${escaped}$`, 'i').test(origin)) {
        return true;
      }
    }
  }
  if (!env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  return false;
}

export const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin ${origin} is not permitted by CyberShield SOC CORS policy`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
