import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(serverRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

function resolveJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured !== 'replace_with_a_strong_64_character_random_hex_secret') {
    return configured;
  }
  if (isProd) {
    throw new Error('JWT_SECRET must be configured with a strong secret in production.');
  }
  
  return crypto.randomBytes(32).toString('hex');
}

function parseAllowedOrigins() {
  const defaults = [
    'http://localhost:4200',
    'http://localhost:8100',
    'capacitor://localhost',
    'https://localhost',
    'https://cybershield-soc-seven.vercel.app',
    'https://*.vercel.app',
  ];
  const configured = [process.env.CORS_ALLOWED_ORIGINS, process.env.CLIENT_URL]
    .filter(Boolean)
    .join(',')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return [...new Set([...defaults, ...configured])];
}

const isTestEnv = nodeEnv === 'test' && process.env.TEST_USE_EXTERNAL !== 'true';

const rawMongoUri = process.env.MONGODB_URI?.trim() || '';
const hasPlaceholderMongo =
  isTestEnv ||
  !rawMongoUri ||
  rawMongoUri.includes('<db_user>') ||
  rawMongoUri.includes('<db_password>') ||
  rawMongoUri.includes('cluster0.example.mongodb.net');

const rawGeminiKey = process.env.GEMINI_API_KEY?.trim() || '';
const hasValidGeminiKey =
  !isTestEnv &&
  Boolean(rawGeminiKey) &&
  rawGeminiKey !== 'your_google_ai_studio_api_key';

const gmailUser = isTestEnv ? '' : process.env.GMAIL_USER?.trim() || '';
const gmailAppPassword = isTestEnv
  ? ''
  : (process.env.GMAIL_APP_PASSWORD?.trim() || '').replace(/\s+/g, '');
const smtpHost = isTestEnv ? '' : process.env.SMTP_HOST?.trim() || '';
const smtpPort = Number(process.env.SMTP_PORT) || 465;
const smtpUser = isTestEnv ? '' : process.env.SMTP_USER?.trim() || '';
const smtpPass = isTestEnv ? '' : process.env.SMTP_PASS?.trim() || '';
const resendApiKey = isTestEnv ? '' : process.env.RESEND_API_KEY?.trim() || '';
const brevoApiKey = isTestEnv ? '' : process.env.BREVO_API_KEY?.trim() || '';
const smtpFrom =
  process.env.SMTP_FROM?.trim() ||
  (gmailUser ? `CyberShield SOC <${gmailUser}>` : 'CyberShield SOC <no-reply@cybershield-soc.local>');

export const env = {
  nodeEnv,
  isProd,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT) || 5000,
  mongoUri: hasPlaceholderMongo ? '' : rawMongoUri,
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: hasValidGeminiKey ? rawGeminiKey : '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  gmailUser,
  gmailAppPassword,
  smtpHost,
  smtpPort,
  smtpUser,
  smtpPass,
  resendApiKey,
  brevoApiKey,
  smtpFrom,
  otpExpiresMinutes: Math.max(2, Math.min(30, Number(process.env.OTP_EXPIRES_MINUTES) || 10)),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:4200',
  allowedOrigins: parseAllowedOrigins(),
  devStorePath: path.join(serverRoot, '.data', 'dev-store.json'),
};
