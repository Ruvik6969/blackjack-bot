import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from './env.js';
import { prisma } from './db.js';
import { verifyInitData, type TelegramUser } from './telegram.js';

declare module 'fastify' {
  interface FastifyRequest {
    telegramUser: TelegramUser;
  }
}

/**
 * Every API call carries the Telegram initData string:
 *
 *   Authorization: tma <initData>
 *
 * The signature is checked on every request — the client is never trusted to say who it is.
 * In development only, `Authorization: dev <id>` is accepted so the app can be opened
 * in a normal browser.
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = request.headers.authorization ?? '';
  const [scheme, ...rest] = header.split(' ');
  const value = rest.join(' ');

  if (scheme === 'dev') {
    if (!env.allowDevAuth) {
      await reply.code(401).send({ error: 'dev authentication is disabled on this server' });
      return;
    }
    const id = value.trim() || 'dev-user';
    request.telegramUser = { id, firstName: 'Dev', username: 'dev' };
    await touchUser(request.telegramUser);
    return;
  }

  if (scheme !== 'tma' || !value) {
    await reply.code(401).send({ error: 'expected an "Authorization: tma <initData>" header' });
    return;
  }

  const result = verifyInitData(value, env.botToken, env.initDataMaxAgeSeconds);
  if (!result.ok || !result.user) {
    request.log.warn({ reason: result.reason }, 'rejected initData');
    await reply.code(401).send({ error: `invalid initData: ${result.reason ?? 'unknown reason'}` });
    return;
  }

  request.telegramUser = result.user;
  await touchUser(result.user);
}

async function touchUser(user: TelegramUser): Promise<void> {
  await prisma.user.upsert({
    where: { id: user.id },
    update: {
      username: user.username ?? null,
      firstName: user.firstName ?? null,
      languageCode: user.languageCode ?? null,
    },
    create: {
      id: user.id,
      username: user.username ?? null,
      firstName: user.firstName ?? null,
      languageCode: user.languageCode ?? null,
    },
  });
}
