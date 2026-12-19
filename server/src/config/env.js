import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { z } from 'zod';

const envPath = new URL('../../.env', import.meta.url);

export function loadLocalEnv() {
  if (existsSync(envPath)) loadEnvFile(envPath);
}

function isTimezone(value) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const settings = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGIN: z.url({ protocol: /^https?$/ }).refine((value) => {
    return URL.canParse(value) && new URL(value).origin === value;
  }).default('http://localhost:5173'),
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().regex(/^[1-9]\d*[mhd]$/).default('8h'),
  BUSINESS_TIMEZONE: z.string().refine(isTimezone).default('Asia/Kolkata'),
});

export function readEnv(source = process.env) {
  const parsed = settings.safeParse(source);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map(({ path }) => path.join('.')))];
    throw new Error(`Missing or invalid environment configuration: ${fields.join(', ')}`);
  }
  return parsed.data;
}
