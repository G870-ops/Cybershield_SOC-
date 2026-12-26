import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error.middleware.js';

let cachedTransporter = null;
const testOtpOutbox = new Map();

export function isEmailConfigured() {
  const hasGmail = Boolean(env.gmailUser && env.gmailAppPassword);
  const hasCustomSmtp = Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
  return hasGmail || hasCustomSmtp;
}

function getTransporter() {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  if (env.gmailUser && env.gmailAppPassword) {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: env.gmailUser,
        pass: env.gmailAppPassword,
      },
    });
    return cachedTransporter;
  }

  if (env.smtpHost && env.smtpUser && env.smtpPass) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    return cachedTransporter;
  }

  return null;
}

export function maskEmail(email = '') {
  const clean = String(email).trim().toLowerCase();
  const [localPart, domain] = clean.split('@');
  if (!localPart || !domain) {
    return clean;
  }
  if (localPart.length <= 2) {
    return `${localPart[0]}*@${domain}`;
  }
  return `${localPart[0]}${'*'.repeat(Math.min(localPart.length - 2, 6))}${localPart[localPart.length - 1]}@${domain}`;
}

export function getLastTestOtp(email) {
  if (!env.isTest) {
    return null;
  }
  return testOtpOutbox.get(String(email || '').trim().toLowerCase()) || null;
}

export function clearTestOutbox() {
  testOtpOutbox.clear();
}

function getPurposeMeta(purpose) {
  switch (purpose) {
    case 'register':
      return {
        subject: 'Verify your CyberShield SOC account',
        heading: 'Account Verification Code',
        action: 'complete your account registration',
      };
    case 'forgot-password':
      return {
        subject: 'CyberShield SOC password reset code',
        heading: 'Password Reset Code',
        action: 'reset your CyberShield SOC password',
      };
    default:
      return {
        subject: 'CyberShield SOC sign-in verification code',
        heading: 'Sign-In Verification Code',
        action: 'sign in to your CyberShield SOC workspace',
      };
  }
}

export async function sendOtpEmail({ toEmail, callsign, otp, purpose, expiresMinutes }) {
  const cleanEmail = String(toEmail).trim().toLowerCase();
  const meta = getPurposeMeta(purpose);
  const transporter = getTransporter();

  if (!transporter) {
    if (env.isProd) {
      throw new AppError(
        'Email OTP delivery is not configured on the server. Set GMAIL_USER and GMAIL_APP_PASSWORD.',
        503,
        'EMAIL_NOT_CONFIGURED'
      );
    }

    if (env.isTest) {
      testOtpOutbox.set(cleanEmail, { otp, purpose, sentAt: Date.now() });
      return { deliveryMode: 'test-capture' };
    }

    console.warn(
      `\n[OTP Mailer - Dev Console] Gmail SMTP not configured in server/.env.\n` +
        `  Recipient : ${cleanEmail}\n` +
        `  Purpose   : ${purpose}\n` +
        `  OTP Code  : ${otp} (expires in ${expiresMinutes}m)\n`
    );
    return { deliveryMode: 'console-dev' };
  }

  const textBody = [
    `Hello ${callsign || 'Analyst'},`,
    '',
    `Use this one-time verification code to ${meta.action}:`,
    '',
    `    ${otp}`,
    '',
    `This code expires in ${expiresMinutes} minutes.`,
    'If you did not initiate this request, ignore this email and review your credentials.',
    '',
    '— CyberShield SOC Security',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#090d16; color:#e2e8f0; padding:24px; border-radius:8px; max-width:520px;">
      <div style="font-size:13px; color:#38bdf8; font-weight:600; margin-bottom:8px;">CyberShield SOC</div>
      <h2 style="margin:0 0 12px 0; font-size:20px; color:#ffffff;">${meta.heading}</h2>
      <p style="margin:0 0 18px 0; font-size:14px; color:#cbd5e1; line-height:1.5;">
        Hello ${escapeHtml(callsign || 'Analyst')}, use the 6-digit verification code below to ${meta.action}:
      </p>
      <div style="background:#0f1522; border:1px solid #334155; border-radius:6px; padding:16px; text-align:center; font-family:monospace; font-size:28px; font-weight:700; letter-spacing:8px; color:#ffffff; margin-bottom:18px;">
        ${otp}
      </div>
      <p style="margin:0 0 8px 0; font-size:12px; color:#94a3b8;">
        This code expires in ${expiresMinutes} minutes and can only be used once.
      </p>
      <p style="margin:0; font-size:12px; color:#64748b;">
        If you did not request this code, ignore this message.
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: env.smtpFrom,
      to: cleanEmail,
      subject: meta.subject,
      text: textBody,
      html: htmlBody,
    });
    return { deliveryMode: 'smtp' };
  } catch (err) {
    console.error('[OTP Mailer] SMTP delivery failed:', err.message);
    throw new AppError(
      'Unable to send verification code to your email right now. Check SMTP/Gmail settings.',
      502,
      'EMAIL_DELIVERY_FAILED'
    );
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
