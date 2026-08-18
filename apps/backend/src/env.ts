import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = dirname(fileURLToPath(import.meta.url));

/** Load .env from the app folder first, then fall back to the repo root. */
for (const candidate of [resolve(here, '../.env'), resolve(here, '../../.env'), resolve(here, '../../../.env')]) {
  if (existsSync(candidate)) dotenv.config({ path: candidate });
}

function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function bool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return value === '1' || value.toLowerCase() === 'true';
}

const nodeEnv = optional('NODE_ENV', 'development');

export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(optional('PORT', '3001')),
  host: optional('HOST', '0.0.0.0'),
  botToken: optional('BOT_TOKEN', ''),
  databaseUrl: optional('DATABASE_URL', 'file:./prisma/dev.db'),
  /** Comma separated list of origins allowed to call the API. */
  corsOrigins: optional('CORS_ORIGINS', 'http://localhost:5173')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  /** How long a signed initData payload stays valid, in seconds. */
  initDataMaxAgeSeconds: Number(optional('INIT_DATA_MAX_AGE', '86400')),
  /**
   * Development escape hatch: lets you call the API from a browser without Telegram.
   * The server refuses to enable it in production.
   */
  allowDevAuth: bool('ALLOW_DEV_AUTH', nodeEnv !== 'production'),
  rateLimitMax: Number(optional('RATE_LIMIT_MAX', '300')),
  rateLimitWindow: optional('RATE_LIMIT_WINDOW', '1 minute'),
  logLevel: optional('LOG_LEVEL', nodeEnv === 'production' ? 'info' : 'debug'),
};

export function assertProductionConfig(): void {
  if (!env.isProduction) return;
  const problems: string[] = [];
  if (!env.botToken) problems.push('BOT_TOKEN is required in production — initData cannot be verified without it.');
  if (env.allowDevAuth) problems.push('ALLOW_DEV_AUTH must be off in production.');
  if (problems.length > 0) throw new Error(`Refusing to start:\n  - ${problems.join('\n  - ')}`);
}
