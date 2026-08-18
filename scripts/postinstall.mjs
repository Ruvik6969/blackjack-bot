import { spawnSync } from 'node:child_process';
import { prismaEntry, resolvePrismaTarget } from './prisma-schema.mjs';

/**
 * Generates the Prisma client after every install.
 *
 * This has to happen at install time rather than at start time: the backend's
 * TypeScript build imports types from the generated client, so a build that runs
 * before `generate` fails with a wall of missing-type errors that says nothing about
 * the real cause.
 */
const target = resolvePrismaTarget();

let prisma;
try {
  prisma = prismaEntry();
} catch {
  // A frontend-only clone, or an install that has not reached the dev dependencies
  // yet, has no Prisma to run. That is not worth failing the whole install over.
  console.log('[postinstall] prisma is not installed here — skipping client generation.');
  process.exit(0);
}

console.log(`[postinstall] generating Prisma client (${target.isPostgres ? 'postgresql' : 'sqlite'})`);

const result = spawnSync(process.execPath, [prisma, 'generate', '--schema', target.schema], {
  cwd: target.cwd,
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: target.url },
});

if (result.status !== 0) {
  console.error(
    '[postinstall] Prisma client generation failed.\n' +
      'The backend cannot build without it. Run it by hand to see the full error:\n' +
      `  npx prisma generate --schema ${target.schema}   (from apps/backend)`,
  );
  process.exit(result.status ?? 1);
}
