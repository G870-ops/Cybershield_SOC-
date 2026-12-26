import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error.middleware.js';
import { maskEmail, sendOtpEmail } from './mailerService.js';
import {
  assertRegistrationAvailable,
  authenticateUser,
  createOtpChallengeRecord,
  createVerifiedUserFromPending,
  deleteOtpChallengeRecord,
  findOtpChallengeRecord,
  findUserByEmailOrUsername,
  markUserLastActive,
  setUserPasswordById,
  updateOtpChallengeRecord,
  validateUserRegistrationInput,
} from './persistenceService.js';

const MAX_OTP_ATTEMPTS = 5;
const MAX_OTP_RESENDS = 5;
const RESEND_COOLDOWN_MS = 30 * 1000;

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(challengeId, otp) {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${challengeId}:${otp}`)
    .digest('hex');
}

function verifyOtpHash(challengeId, candidateOtp, expectedHash) {
  const cleanOtp = String(candidateOtp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return false;
  }
  const actualBuf = Buffer.from(hashOtp(challengeId, cleanOtp), 'hex');
  const expectedBuf = Buffer.from(String(expectedHash || ''), 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

async function issueChallenge({ purpose, email, callsign, userId = null, pendingUser = null }) {
  const challengeId = crypto.randomUUID();
  const otp = generateSixDigitOtp();
  const expiresMinutes = env.otpExpiresMinutes;
  const now = Date.now();
  const expiresAt = new Date(now + expiresMinutes * 60 * 1000);

  await createOtpChallengeRecord({
    challengeId,
    purpose,
    email: email.toLowerCase(),
    userId,
    pendingUser,
    otpHash: hashOtp(challengeId, otp),
    attempts: 0,
    resendCount: 0,
    lastSentAt: new Date(now),
    expiresAt,
  });

  let deliveryMode;
  try {
    const result = await sendOtpEmail({
      toEmail: email,
      callsign,
      otp,
      purpose,
      expiresMinutes,
    });
    deliveryMode = result.deliveryMode;
  } catch (err) {
    await deleteOtpChallengeRecord(challengeId).catch(() => {});
    throw err;
  }

  return {
    requiresOtp: true,
    challengeId,
    purpose,
    emailMasked: maskEmail(email),
    expiresInSeconds: expiresMinutes * 60,
    resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
    deliveryMode,
  };
}

async function validateAndConsumeChallenge({ challengeId, otp, expectedPurposes }) {
  const cleanId = String(challengeId || '').trim();
  const cleanOtp = String(otp || '').trim();
  if (!cleanId || !cleanOtp) {
    throw new AppError('Verification challenge ID and 6-digit OTP are required', 400, 'VALIDATION_ERROR');
  }

  const challenge = await findOtpChallengeRecord(cleanId);
  if (!challenge) {
    throw new AppError('OTP session expired or not found. Request a new code.', 404, 'OTP_NOT_FOUND');
  }

  if (!expectedPurposes.includes(challenge.purpose)) {
    throw new AppError('OTP challenge purpose mismatch', 400, 'OTP_PURPOSE_MISMATCH');
  }

  const expiresAtMs = new Date(challenge.expiresAt).getTime();
  if (Date.now() > expiresAtMs) {
    await deleteOtpChallengeRecord(cleanId);
    throw new AppError('Verification code has expired. Request a new OTP.', 410, 'OTP_EXPIRED');
  }

  if ((challenge.attempts || 0) >= MAX_OTP_ATTEMPTS) {
    await deleteOtpChallengeRecord(cleanId);
    throw new AppError('Too many invalid OTP attempts. Start again to request a new code.', 429, 'OTP_LOCKED');
  }

  const valid = verifyOtpHash(cleanId, cleanOtp, challenge.otpHash);
  if (!valid) {
    const nextAttempts = (challenge.attempts || 0) + 1;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      await deleteOtpChallengeRecord(cleanId);
      throw new AppError(
        'Too many invalid OTP attempts. Request a fresh verification code.',
        429,
        'OTP_LOCKED'
      );
    }
    await updateOtpChallengeRecord(cleanId, { attempts: nextAttempts });
    throw new AppError(
      `Invalid verification code. ${MAX_OTP_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      400,
      'INVALID_OTP'
    );
  }

  await deleteOtpChallengeRecord(cleanId);
  return challenge;
}

export async function startRegistrationOtp(input) {
  const payload = validateUserRegistrationInput(input);
  await assertRegistrationAvailable({
    username: payload.username,
    email: payload.email,
  });

  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(payload.password, salt);

  return issueChallenge({
    purpose: 'register',
    email: payload.email,
    callsign: payload.callsign,
    pendingUser: {
      username: payload.username,
      email: payload.email,
      passwordHash,
      callsign: payload.callsign,
      avatarCode: payload.avatarCode,
    },
  });
}

export async function startLoginOtp({ identifier, password }) {
  const user = await authenticateUser({ identifier, password });
  const profile = user.toAuthProfile();

  return issueChallenge({
    purpose: 'login',
    email: profile.email,
    callsign: profile.callsign,
    userId: profile.id,
  });
}

export async function verifyAuthOtp({ challengeId, otp }) {
  const challenge = await validateAndConsumeChallenge({
    challengeId,
    otp,
    expectedPurposes: ['login', 'register'],
  });

  if (challenge.purpose === 'register') {
    if (!challenge.pendingUser) {
      throw new AppError('Pending registration data missing', 400, 'VALIDATION_ERROR');
    }
    const user = await createVerifiedUserFromPending(challenge.pendingUser);
    return { user, purpose: 'register' };
  }

  const user = await markUserLastActive(challenge.userId);
  if (!user) {
    throw new AppError('Operator account no longer exists', 404, 'USER_NOT_FOUND');
  }
  return { user, purpose: 'login' };
}

export async function startForgotPasswordOtp({ email, identifier }) {
  const lookup = String(email || identifier || '').trim();
  if (!lookup) {
    throw new AppError('Registered email address is required', 400, 'VALIDATION_ERROR');
  }

  const user = await findUserByEmailOrUsername(lookup);
  if (!user) {
    throw new AppError('No operator account found for that email or username', 404, 'USER_NOT_FOUND');
  }

  const profile = user.toAuthProfile();
  return issueChallenge({
    purpose: 'forgot-password',
    email: profile.email,
    callsign: profile.callsign,
    userId: profile.id,
  });
}

export async function completePasswordResetWithOtp({ challengeId, otp, newPassword }) {
  const next = String(newPassword || '');
  if (next.length < 8) {
    throw new AppError('New password must be at least 8 characters long', 400, 'VALIDATION_ERROR');
  }

  const challenge = await validateAndConsumeChallenge({
    challengeId,
    otp,
    expectedPurposes: ['forgot-password'],
  });

  await setUserPasswordById(challenge.userId, next);
  return {
    emailMasked: maskEmail(challenge.email),
  };
}

export async function resendAuthOtp({ challengeId }) {
  const cleanId = String(challengeId || '').trim();
  if (!cleanId) {
    throw new AppError('Challenge ID is required to resend OTP', 400, 'VALIDATION_ERROR');
  }

  const challenge = await findOtpChallengeRecord(cleanId);
  if (!challenge) {
    throw new AppError('OTP session expired or not found. Start again.', 404, 'OTP_NOT_FOUND');
  }

  if ((challenge.resendCount || 0) >= MAX_OTP_RESENDS) {
    await deleteOtpChallengeRecord(cleanId);
    throw new AppError('Maximum OTP resend limit reached. Start a new request.', 429, 'OTP_RESEND_LIMIT');
  }

  const elapsedMs = Date.now() - new Date(challenge.lastSentAt).getTime();
  if (elapsedMs < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
    throw new AppError(`Wait ${waitSec}s before requesting another OTP.`, 429, 'OTP_COOLDOWN');
  }

  const otp = generateSixDigitOtp();
  const expiresMinutes = env.otpExpiresMinutes;
  const now = Date.now();
  const expiresAt = new Date(now + expiresMinutes * 60 * 1000);

  await updateOtpChallengeRecord(cleanId, {
    otpHash: hashOtp(cleanId, otp),
    attempts: 0,
    resendCount: (challenge.resendCount || 0) + 1,
    lastSentAt: new Date(now),
    expiresAt,
  });

  const callsign = challenge.pendingUser?.callsign || 'Analyst';
  const { deliveryMode } = await sendOtpEmail({
    toEmail: challenge.email,
    callsign,
    otp,
    purpose: challenge.purpose,
    expiresMinutes,
  });

  return {
    requiresOtp: true,
    challengeId: cleanId,
    purpose: challenge.purpose,
    emailMasked: maskEmail(challenge.email),
    expiresInSeconds: expiresMinutes * 60,
    resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
    deliveryMode,
  };
}
