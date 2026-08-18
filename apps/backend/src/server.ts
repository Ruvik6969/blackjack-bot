import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { env } from './env.js';
import { registerRoutes } from './routes.js';

export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: env.logLevel },
    // Telegram sends fairly small payloads; anything bigger is a mistake or an attack.
    bodyLimit: 256 * 1024,
    trustProxy: true,
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      // Telegram's in-app WebView sends no Origin header for some requests.
      if (!origin) return callback(null, true);
      if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`origin ${origin} is not allowed`), false);
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  await app.register(rateLimit, {
    max: env.rateLimitMax,
    timeWindow: env.rateLimitWindow,
    keyGenerator: (request) => {
      const header = request.headers.authorization ?? '';
      // Rate limit per Telegram user where possible, per IP otherwise.
      return header.length > 16 ? header.slice(0, 64) : (request.ip ?? 'anonymous');
    },
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    // A schema failure means the request was wrong, so it must not surface as a 500.
    if (error instanceof ZodError) {
      request.log.warn({ issues: error.issues }, 'rejected malformed request');
      reply.code(400).send({ error: 'invalid request', details: error.issues });
      return;
    }
    const status = error.statusCode ?? 500;
    if (status >= 500) request.log.error({ err: error }, 'request failed');
    else request.log.warn({ err: error.message }, 'request rejected');
    reply.code(status).send({
      error: status >= 500 && env.isProduction ? 'internal server error' : error.message,
    });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({ error: `no route for ${request.method} ${request.url}` });
  });

  await registerRoutes(app);
  return app;
}
