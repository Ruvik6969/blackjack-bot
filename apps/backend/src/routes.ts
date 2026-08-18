import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from './auth.js';
import { prisma } from './db.js';

const RESULTS = ['win', 'lose', 'push', 'blackjack', 'surrender'] as const;

export const handSchema = z.object({
  playerCards: z.string().min(1).max(64),
  dealerCards: z.string().min(1).max(64),
  action: z.enum(['hit', 'stand', 'double', 'split', 'surrender', 'none']),
  // These use nullish rather than optional: a hand with no recommendation (a natural,
  // or a bust) genuinely has null here, and the client should not have to strip it.
  recommended: z.enum(['hit', 'stand', 'double', 'split', 'surrender', 'none']).nullish(),
  result: z.enum(RESULTS),
  bet: z.number().finite().min(0).max(1e9),
  payout: z.number().finite().min(-1e9).max(1e9),
  ev: z.number().finite().min(-100).max(100),
  trueCount: z.number().finite().min(-100).max(100).nullish(),
  rules: z.record(z.unknown()),
  detail: z.record(z.unknown()).nullish(),
  playedAt: z.string().datetime().optional(),
});

const settingsSchema = z.object({
  data: z.record(z.unknown()),
});

/** Rows a single request may return, so a huge history cannot exhaust the server. */
export const MAX_PAGE = 500;

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'blackjack-assistant-backend',
    time: new Date().toISOString(),
  }));

  await app.register(async (api) => {
    api.addHook('preHandler', authenticate);

    api.get('/api/me', async (request) => {
      const user = await prisma.user.findUnique({
        where: { id: request.telegramUser.id },
        select: { id: true, username: true, firstName: true, languageCode: true, createdAt: true },
      });
      const hands = await prisma.hand.count({ where: { userId: request.telegramUser.id } });
      return { user, hands };
    });

    api.get('/api/settings', async (request) => {
      const row = await prisma.settings.findUnique({ where: { userId: request.telegramUser.id } });
      if (!row) return { data: null, updatedAt: null };
      return { data: JSON.parse(row.data) as unknown, updatedAt: row.updatedAt };
    });

    api.put('/api/settings', async (request, reply) => {
      const parsed = settingsSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid settings payload', details: parsed.error.issues });
      const serialised = JSON.stringify(parsed.data.data);
      if (serialised.length > 64_000) return reply.code(413).send({ error: 'settings payload is too large' });
      const row = await prisma.settings.upsert({
        where: { userId: request.telegramUser.id },
        update: { data: serialised },
        create: { userId: request.telegramUser.id, data: serialised },
      });
      return { ok: true, updatedAt: row.updatedAt };
    });

    api.get('/api/hands', async (request, reply) => {
      // Bad query strings are the client's mistake, not the server's: answer 400, not 500.
      const parsed = z
        .object({
          limit: z.coerce.number().int().min(1).max(MAX_PAGE).default(50),
          before: z.string().datetime().optional(),
        })
        .safeParse(request.query);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid query', details: parsed.error.issues });
      const query = parsed.data;

      const rows = await prisma.hand.findMany({
        where: {
          userId: request.telegramUser.id,
          ...(query.before ? { playedAt: { lt: new Date(query.before) } } : {}),
        },
        orderBy: { playedAt: 'desc' },
        take: query.limit,
      });
      return { hands: rows.map(serialiseHand), nextBefore: rows.length === query.limit ? rows[rows.length - 1].playedAt : null };
    });

    api.get('/api/hands/:id', async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const row = await prisma.hand.findFirst({ where: { id, userId: request.telegramUser.id } });
      if (!row) return reply.code(404).send({ error: 'hand not found' });
      return serialiseHand(row);
    });

    api.post('/api/hands', async (request, reply) => {
      const parsed = handSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid hand payload', details: parsed.error.issues });
      const hand = parsed.data;
      const row = await prisma.hand.create({
        data: {
          userId: request.telegramUser.id,
          playerCards: hand.playerCards,
          dealerCards: hand.dealerCards,
          action: hand.action,
          recommended: hand.recommended ?? null,
          result: hand.result,
          bet: hand.bet,
          payout: hand.payout,
          ev: hand.ev,
          trueCount: hand.trueCount ?? null,
          rules: JSON.stringify(hand.rules),
          detail: hand.detail ? JSON.stringify(hand.detail) : null,
          ...(hand.playedAt ? { playedAt: new Date(hand.playedAt) } : {}),
        },
      });
      return reply.code(201).send(serialiseHand(row));
    });

    api.delete('/api/hands', async (request) => {
      const result = await prisma.hand.deleteMany({ where: { userId: request.telegramUser.id } });
      return { ok: true, deleted: result.count };
    });

    api.delete('/api/hands/:id', async (request, reply) => {
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const result = await prisma.hand.deleteMany({ where: { id, userId: request.telegramUser.id } });
      if (result.count === 0) return reply.code(404).send({ error: 'hand not found' });
      return { ok: true };
    });

    api.get('/api/stats', async (request) => {
      const rows = await prisma.hand.findMany({
        where: { userId: request.telegramUser.id },
        orderBy: { playedAt: 'asc' },
        select: { result: true, payout: true, ev: true, bet: true, action: true, playedAt: true },
      });
      return buildStats(rows);
    });

    api.get('/api/export', async (request, reply) => {
      const { format } = z.object({ format: z.enum(['json', 'csv']).default('json') }).parse(request.query);
      const rows = await prisma.hand.findMany({
        where: { userId: request.telegramUser.id },
        orderBy: { playedAt: 'asc' },
      });
      if (format === 'csv') {
        reply.header('content-type', 'text/csv; charset=utf-8');
        reply.header('content-disposition', 'attachment; filename="blackjack-history.csv"');
        return toCsv(rows.map(serialiseHand));
      }
      reply.header('content-type', 'application/json; charset=utf-8');
      reply.header('content-disposition', 'attachment; filename="blackjack-history.json"');
      return { exportedAt: new Date().toISOString(), hands: rows.map(serialiseHand) };
    });
  });
}

type HandRow = {
  id: string;
  playedAt: Date;
  playerCards: string;
  dealerCards: string;
  action: string;
  recommended: string | null;
  result: string;
  bet: number;
  payout: number;
  ev: number;
  trueCount: number | null;
  rules: string;
  detail: string | null;
};

function serialiseHand(row: HandRow) {
  return {
    id: row.id,
    playedAt: row.playedAt.toISOString(),
    playerCards: row.playerCards,
    dealerCards: row.dealerCards,
    action: row.action,
    recommended: row.recommended,
    result: row.result,
    bet: row.bet,
    payout: row.payout,
    ev: row.ev,
    trueCount: row.trueCount,
    rules: safeParse(row.rules),
    detail: row.detail ? safeParse(row.detail) : null,
  };
}

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

interface StatRow {
  result: string;
  payout: number;
  ev: number;
  bet: number;
  action: string;
  playedAt: Date;
}

export function buildStats(rows: StatRow[]) {
  let wins = 0;
  let losses = 0;
  let pushes = 0;
  let blackjacks = 0;
  let surrenders = 0;
  let doubles = 0;
  let splits = 0;
  let net = 0;
  let wagered = 0;
  let evSum = 0;
  let best = 0;
  let worst = 0;
  let bankroll = 0;
  let peak = 0;
  let maxDrawdown = 0;
  const curve: { index: number; bankroll: number; playedAt: string }[] = [];

  rows.forEach((row, index) => {
    if (row.result === 'win') wins++;
    else if (row.result === 'blackjack') {
      wins++;
      blackjacks++;
    } else if (row.result === 'push') pushes++;
    else if (row.result === 'surrender') {
      losses++;
      surrenders++;
    } else losses++;

    if (row.action === 'double') doubles++;
    if (row.action === 'split') splits++;

    net += row.payout;
    wagered += row.bet;
    evSum += row.ev;
    if (row.payout > best) best = row.payout;
    if (row.payout < worst) worst = row.payout;

    bankroll += row.payout;
    if (bankroll > peak) peak = bankroll;
    else if (peak - bankroll > maxDrawdown) maxDrawdown = peak - bankroll;
    curve.push({ index: index + 1, bankroll, playedAt: row.playedAt.toISOString() });
  });

  const total = rows.length;
  const decided = wins + losses;
  return {
    hands: total,
    wins,
    losses,
    pushes,
    blackjacks,
    surrenders,
    doubles,
    splits,
    net,
    wagered,
    winRate: total > 0 ? wins / total : 0,
    loseRate: total > 0 ? losses / total : 0,
    pushRate: total > 0 ? pushes / total : 0,
    /** Win rate ignoring pushes, which is how most players think about it. */
    decidedWinRate: decided > 0 ? wins / decided : 0,
    averageResult: total > 0 ? net / total : 0,
    averageEv: total > 0 ? evSum / total : 0,
    /** Actual return per unit wagered. */
    realisedEdge: wagered > 0 ? net / wagered : 0,
    biggestWin: best,
    biggestLoss: worst,
    maxDrawdown,
    curve: curve.slice(-500),
  };
}

function toCsv(rows: ReturnType<typeof serialiseHand>[]): string {
  const header = [
    'id',
    'playedAt',
    'playerCards',
    'dealerCards',
    'action',
    'recommended',
    'result',
    'bet',
    'payout',
    'ev',
    'trueCount',
  ];
  const escape = (value: unknown): string => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [header.join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.playedAt,
        row.playerCards,
        row.dealerCards,
        row.action,
        row.recommended,
        row.result,
        row.bet,
        row.payout,
        row.ev,
        row.trueCount,
      ]
        .map(escape)
        .join(','),
    );
  }
  return lines.join('\n');
}
