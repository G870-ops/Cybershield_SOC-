import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 500 : 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_AUTH',
      message: 'Too many authentication attempts. Wait 15 minutes before retrying.',
    },
  },
});

export const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 500 : 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_OTP',
      message: 'Too many OTP requests or verification attempts. Wait 15 minutes before retrying.',
    },
  },
});

export const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  limit: env.isTest ? 1000 : 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_API',
      message: 'Rate limit exceeded. Slow down SOC telemetry requests.',
    },
  },
});
