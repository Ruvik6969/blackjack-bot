import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = dirname(fileURLToPath(import.meta.url));

for (const candidate of [resolve(here, '../.env'), resolve(here, '../../.env'), resolve(here, '../../../.env')]) {
  if (existsSync(candidate)) dotenv.config({ path: candidate });
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Copy .env.example to .env and fill it in — see the README section "Creating the Telegram bot".`,
    );
  }
  return value;
}

export const env = {
  botToken: required('BOT_TOKEN'),
  webAppUrl: required('WEBAPP_URL'),
  botName: process.env.BOT_NAME || 'Blackjack Assistant',
  /** Set to expose a /health endpoint for container health checks. Off when unset. */
  healthPort: process.env.HEALTH_PORT ? Number(process.env.HEALTH_PORT) : null,
};

export function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}
