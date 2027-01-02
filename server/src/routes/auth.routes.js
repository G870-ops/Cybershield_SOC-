import { Router } from 'express';
import { requireAuth, signAccessToken } from '../middleware/auth.middleware.js';
import { authLimiter, otpLimiter } from '../middleware/rateLimit.middleware.js';
import { AVATAR_CODES } from '../models/User.js';
import {
  completePasswordResetWithOtp,
  resendAuthOtp,
  startForgotPasswordOtp,
  startLoginOtp,
  startRegistrationOtp,
  verifyAuthOtp,
} from '../services/otpService.js';
import {
  changeUserPassword,
  ensureDemoAnalystUser,
  updateUserProfile,
} from '../services/persistenceService.js';

const router = Router();

router.post('/register', authLimiter, async (req, res) => {
  const { username, email, password, callsign, avatarCode } = req.body || {};
  const challenge = await startRegistrationOtp({
    username,
    email,
    password,
    callsign,
    avatarCode,
  });

  res.status(202).json({
    success: true,
    data: challenge,
  });
});

router.post('/login', authLimiter, async (req, res) => {
  const { identifier, email, username, password } = req.body || {};
  const loginId = identifier || email || username;
  const challenge = await startLoginOtp({ identifier: loginId, password });

  res.json({
    success: true,
    data: challenge,
  });
});

router.post('/demo-login', authLimiter, async (_req, res) => {
  const user = await ensureDemoAnalystUser();
  const token = signAccessToken(user);

  res.json({
    success: true,
    data: {
      token,
      user: user.toAuthProfile(),
    },
  });
});

router.post('/verify-otp', otpLimiter, async (req, res) => {
  const { challengeId, otp } = req.body || {};
  const { user, purpose } = await verifyAuthOtp({ challengeId, otp });
  const token = signAccessToken(user);

  res.status(purpose === 'register' ? 201 : 200).json({
    success: true,
    data: {
      token,
      user: user.toAuthProfile(),
    },
  });
});

router.post('/resend-otp', otpLimiter, async (req, res) => {
  const { challengeId } = req.body || {};
  const challenge = await resendAuthOtp({ challengeId });

  res.json({
    success: true,
    data: challenge,
  });
});

router.post('/forgot-password', authLimiter, otpLimiter, async (req, res) => {
  const { email, identifier } = req.body || {};
  const challenge = await startForgotPasswordOtp({ email, identifier });

  res.json({
    success: true,
    data: challenge,
  });
});

router.post('/reset-password', otpLimiter, async (req, res) => {
  const { challengeId, otp, newPassword } = req.body || {};
  const result = await completePasswordResetWithOtp({
    challengeId,
    otp,
    newPassword,
  });

  res.json({
    success: true,
    data: {
      message: 'Password reset successful. Sign in with your new password.',
      ...result,
    },
  });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({
    success: true,
    data: {
      user: req.user.toAuthProfile(),
      avatarOptions: AVATAR_CODES,
    },
  });
});

router.patch('/profile', requireAuth, async (req, res) => {
  const { callsign, avatarCode } = req.body || {};
  const updated = await updateUserProfile(req.user.id || req.user._id, {
    callsign,
    avatarCode,
  });

  res.json({
    success: true,
    data: {
      user: updated.toAuthProfile(),
    },
  });
});

router.patch('/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  await changeUserPassword(req.user.id || req.user._id, {
    currentPassword,
    newPassword,
  });

  res.json({
    success: true,
    data: { message: 'Password updated successfully' },
  });
});

export default router;
