import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './error.middleware.js';
import { findUserById } from '../services/persistenceService.js';

export function signAccessToken(user) {
  const userId = String(user.id || user._id);
  return jwt.sign(
    {
      sub: userId,
      username: user.username,
      role: user.role || 'analyst',
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

export function extractBearerToken(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') {
    return null;
  }
  const [scheme, token] = headerValue.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
    return null;
  }
  return token.trim();
}

export async function requireAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new AppError('Authentication token is required', 401, 'AUTH_REQUIRED');
    }
    const decoded = verifyAccessToken(token);
    const user = await findUserById(decoded.sub);
    if (!user) {
      throw new AppError('Operator account no longer exists', 401, 'ACCOUNT_NOT_FOUND');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return next();
    }
    const decoded = verifyAccessToken(token);
    const user = await findUserById(decoded.sub);
    if (user) {
      req.user = user;
    }
    next();
  } catch {
    next();
  }
}
