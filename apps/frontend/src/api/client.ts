import { initDataString, isInTelegram } from '@/telegram/sdk';

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const DEV_USER_ID = import.meta.env.VITE_DEV_USER_ID ?? '1';

export const apiConfigured = API_URL.length > 0;

export interface StoredHand {
  id: string;
  playedAt: string;
  playerCards: string;
  dealerCards: string;
  action: string;
  recommended: string | null;
  result: string;
  bet: number;
  payout: number;
  ev: number;
  trueCount: number | null;
  rules: unknown;
  detail: unknown;
}

export interface ServerStats {
  hands: number;
  wins: number;
  losses: number;
  pushes: number;
  blackjacks: number;
  surrenders: number;
  doubles: number;
  splits: number;
  net: number;
  wagered: number;
  winRate: number;
  loseRate: number;
  pushRate: number;
  decidedWinRate: number;
  averageResult: number;
  averageEv: number;
  realisedEdge: number;
  biggestWin: number;
  biggestLoss: number;
  maxDrawdown: number;
  curve: { index: number; bankroll: number; playedAt: string }[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * The Telegram initData string is sent on every request and verified server side.
 * Outside Telegram the dev header is used, which the backend only accepts when
 * ALLOW_DEV_AUTH is on.
 */
function authHeader(): string {
  const initData = initDataString();
  if (isInTelegram() && initData) return `tma ${initData}`;
  return `dev ${DEV_USER_ID}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!apiConfigured) throw new ApiError('API is not configured', 0);
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      authorization: authHeader(),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Response had no JSON body; the status line is the best message available.
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),
  me: () => request<{ user: unknown; hands: number }>('/api/me'),

  getSettings: () => request<{ data: unknown; updatedAt: string | null }>('/api/settings'),
  putSettings: (data: unknown) =>
    request<{ ok: true; updatedAt: string }>('/api/settings', { method: 'PUT', body: JSON.stringify({ data }) }),

  listHands: (limit = 100, before?: string) =>
    request<{ hands: StoredHand[]; nextBefore: string | null }>(
      `/api/hands?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`,
    ),
  createHand: (hand: Omit<StoredHand, 'id'>) =>
    request<StoredHand>('/api/hands', { method: 'POST', body: JSON.stringify(hand) }),
  deleteHand: (id: string) => request<{ ok: true }>(`/api/hands/${id}`, { method: 'DELETE' }),
  clearHands: () => request<{ ok: true; deleted: number }>('/api/hands', { method: 'DELETE' }),

  stats: () => request<ServerStats>('/api/stats'),
};

/** True when the backend answers. Used to decide between synced and local-only mode. */
export async function pingApi(): Promise<boolean> {
  if (!apiConfigured) return false;
  try {
    await api.health();
    return true;
  } catch {
    return false;
  }
}
