import { assertProductionConfig, env } from './env.js';
import { disconnect } from './db.js';
import { buildServer } from './server.js';

async function main(): Promise<void> {
  assertProductionConfig();

  const app = await buildServer();

  if (!env.botToken) {
    app.log.warn(
      'BOT_TOKEN is not set: Telegram initData cannot be verified. Only dev authentication will work.',
    );
  }
  if (env.allowDevAuth) {
    app.log.warn('ALLOW_DEV_AUTH is on: "Authorization: dev <id>" is accepted. Never do this in production.');
  }

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'shutting down');
    await app.close();
    await disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: env.host });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
