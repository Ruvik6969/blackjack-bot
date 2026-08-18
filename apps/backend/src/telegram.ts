import { createHmac, timingSafeEqual } from 'node:crypto';

export interface TelegramUser {
  id: string;
  username?: string;
  firstName?: string;
  languageCode?: string;
}

export interface InitDataResult {
  ok: boolean;
  reason?: string;
  user?: TelegramUser;
  authDate?: number;
}

/**
 * Verify a Telegram Mini App `initData` string.
 *
 * Telegram signs the payload with HMAC-SHA256 using a key derived from the bot token,
 * so a valid signature is proof the data came from Telegram and was not tampered with.
 * See https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyInitData(initData: string, botToken: string, maxAgeSeconds: number): InitDataResult {
  if (!botToken) return { ok: false, reason: 'server has no bot token configured' };
  if (!initData) return { ok: false, reason: 'missing initData' };

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { ok: false, reason: 'initData is not a valid query string' };
  }

  const hash = params.get('hash');
  if (!hash) return { ok: false, reason: 'initData has no hash' };

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash' || key === 'signature') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const expected = Buffer.from(computed, 'hex');
  let provided: Buffer;
  try {
    provided = Buffer.from(hash, 'hex');
  } catch {
    return { ok: false, reason: 'hash is not valid hex' };
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { ok: false, reason: 'signature does not match' };
  }

  const authDate = Number(params.get('auth_date') ?? '0');
  if (!Number.isFinite(authDate) || authDate <= 0) return { ok: false, reason: 'missing auth_date' };
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (maxAgeSeconds > 0 && age > maxAgeSeconds) return { ok: false, reason: 'initData has expired' };

  const rawUser = params.get('user');
  if (!rawUser) return { ok: false, reason: 'initData has no user' };
  let parsed: { id?: number; username?: string; first_name?: string; language_code?: string };
  try {
    parsed = JSON.parse(rawUser);
  } catch {
    return { ok: false, reason: 'user field is not valid JSON' };
  }
  if (typeof parsed.id !== 'number') return { ok: false, reason: 'user has no id' };

  return {
    ok: true,
    authDate,
    user: {
      id: String(parsed.id),
      username: parsed.username,
      firstName: parsed.first_name,
      languageCode: parsed.language_code,
    },
  };
}
