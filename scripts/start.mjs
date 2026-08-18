import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { prismaEntry, resolvePrismaTarget } from './prisma-schema.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

/**
 * One entry point for three deployable apps.
 *
 * A platform that builds from the repository root — Railway, Render, Fly — runs
 * `npm start` there and has no way to know which of the three apps this particular
 * container is meant to be. Without this dispatcher the root has no `start` script at
 * all and every service dies immediately with "Missing script: start".
 *
 * The app is chosen by SERVICE, falling back to the platform's own service name so a
 * service called "@bja/bot" needs no configuration whatsoever.
 */
function chooseService() {
  const explicit = process.env.SERVICE?.trim().toLowerCase();
  if (explicit) return explicit;

  const name = (process.env.RAILWAY_SERVICE_NAME ?? '').toLowerCase();
  if (name.includes('backend')) return 'backend';
  if (name.includes('frontend')) return 'frontend';
  if (name.includes('bot')) return 'bot';
  return null;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) {
    console.error(`Could not run ${command}: ${result.error.message}`);
    process.exit(1);
  }
  return result.status ?? 1;
}

/** Brings the database schema up to date, then hands the process to the API server. */
function startBackend() {
  const target = resolvePrismaTarget();

  if (!process.env.DATABASE_URL) {
    console.warn(
      'DATABASE_URL is not set — falling back to a local SQLite file.\n' +
        'On a hosted platform that file lives in the container and is erased on every\n' +
        'redeploy. Attach a Postgres database and the backend will use it automatically.',
    );
  }

  console.log(`Applying database schema (${target.isPostgres ? 'postgresql' : 'sqlite'})...`);
  const migrated = run(process.execPath, [prismaEntry(), ...target.migrateArgs], {
    cwd: target.cwd,
    env: { ...process.env, DATABASE_URL: target.url },
  });
  if (migrated !== 0) {
    console.error('Database schema could not be applied. The API would only fail on every request, so stopping here.');
    process.exit(migrated);
  }

  process.exit(run(process.execPath, ['dist/index.js'], { cwd: target.cwd }));
}

const service = chooseService();

switch (service) {
  case 'backend':
    startBackend();
    break;
  case 'bot':
    process.exit(run(process.execPath, ['dist/index.js'], { cwd: resolve(root, 'apps/bot') }));
    break;
  case 'frontend':
    process.exit(run(process.execPath, ['serve.mjs'], { cwd: resolve(root, 'apps/frontend') }));
    break;
  default:
    console.error(
      'Which app should start? Set SERVICE to one of: backend, bot, frontend.\n' +
        '\n' +
        'On Railway add a variable to each service:\n' +
        '  SERVICE=backend    SERVICE=bot    SERVICE=frontend\n' +
        '\n' +
        `(SERVICE was ${JSON.stringify(process.env.SERVICE ?? null)}, ` +
        `RAILWAY_SERVICE_NAME was ${JSON.stringify(process.env.RAILWAY_SERVICE_NAME ?? null)})`,
    );
    process.exit(1);
}
