import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const backend = resolve(here, '../apps/backend');

/**
 * Which Prisma schema to use, decided by the shape of DATABASE_URL.
 *
 * The repository carries two schemas with identical models and different datasources.
 * Prisma cannot switch provider from an environment variable, so the choice has to be
 * made before `generate` and `migrate` run — which is what this does.
 *
 * SQLite is the local default: it needs no server. A managed Postgres (what Railway
 * hands you) sets DATABASE_URL to a postgres:// URL, and that is the only signal
 * needed to switch the whole backend over.
 */
export function resolvePrismaTarget() {
  const url = process.env.DATABASE_URL ?? '';
  const isPostgres = url.startsWith('postgres://') || url.startsWith('postgresql://');

  return {
    isPostgres,
    cwd: backend,
    schema: isPostgres ? 'prisma/schema.postgres.prisma' : 'prisma/schema.prisma',
    /*
     * `generate` parses the datasource block and rejects a URL that does not match the
     * provider, so a missing DATABASE_URL has to be filled in with something valid.
     * Nothing connects at generate time, so the placeholder is never dialled.
     */
    url: url || 'file:./prisma/dev.db',
    /*
     * Postgres replays the committed migration history, which is transactional and
     * refuses to drop data. SQLite has no migration history here — the file is
     * recreated from the schema instead.
     */
    migrateArgs: isPostgres
      ? ['migrate', 'deploy', '--schema', 'prisma/schema.postgres.prisma']
      : ['db', 'push', '--schema', 'prisma/schema.prisma', '--skip-generate', '--accept-data-loss'],
  };
}

/**
 * Absolute path to Prisma's own JS entry point.
 *
 * Running that file with the current Node binary sidesteps the `.bin` shims entirely.
 * Those shims are `.cmd` files on Windows, which Node has refused to spawn without a
 * shell since 18.20 (CVE-2024-27980) — and turning the shell on is itself deprecated.
 * The `bin` field is part of the package's published contract, so reading it is stable
 * in a way that hardcoding `prisma/build/index.js` would not be.
 */
export function prismaEntry() {
  const require = createRequire(import.meta.url);
  const manifestPath = require.resolve('prisma/package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.prisma;
  if (!bin) throw new Error('The installed prisma package declares no bin entry.');
  return resolve(dirname(manifestPath), bin);
}
