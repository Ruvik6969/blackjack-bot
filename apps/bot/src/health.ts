import { createServer, type Server } from 'node:http';

/**
 * A long-polling bot has no port of its own, so there is nothing for a container
 * orchestrator to probe. This exposes a minimal endpoint that answers 200 only while
 * polling is actually running, which turns "the process exists" into "the bot works".
 *
 * Off unless HEALTH_PORT is set, so local development stays a single process.
 */
export interface HealthState {
  polling: boolean;
  startedAt: number | null;
  lastError: string | null;
  username: string | null;
}

export const health: HealthState = {
  polling: false,
  startedAt: null,
  lastError: null,
  username: null,
};

export function startHealthServer(port: number): Server {
  const server = createServer((request, response) => {
    if (request.url !== '/health' && request.url !== '/') {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'not found' }));
      return;
    }
    const ok = health.polling;
    response.writeHead(ok ? 200 : 503, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({
        status: ok ? 'ok' : 'starting',
        service: 'blackjack-assistant-bot',
        username: health.username,
        uptimeSeconds: health.startedAt === null ? 0 : Math.round((Date.now() - health.startedAt) / 1000),
        lastError: health.lastError,
      }),
    );
  });

  // Never let the health server hold the process open on shutdown.
  server.unref();
  server.listen(port, '0.0.0.0');
  return server;
}
