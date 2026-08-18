import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

/**
 * Static file server for the built Mini App.
 *
 * The production image normally puts nginx in front of `dist/`, but a platform that
 * builds from source with Nixpacks has no web server at all — it runs `npm start` and
 * expects the process to listen on $PORT. This is that process, written against Node
 * built-ins so serving the app adds no dependency.
 *
 * Behaviour matches apps/frontend/nginx.conf: hashed assets are cached hard, every
 * other path falls through to index.html so client-side routing works.
 */
const root = resolve(fileURLToPath(new URL('./dist', import.meta.url)));
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '0.0.0.0';

if (!existsSync(join(root, 'index.html'))) {
  console.error(
    `No build found at ${root}.\n` + 'Run `npm run build --workspace @bja/frontend` before starting the server.',
  );
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.map', '.txt', '.webmanifest']);

/**
 * Maps a request path to a file inside `dist`, or to index.html when nothing matches.
 * Returns null only for paths that try to climb out of the directory.
 */
function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  // `normalize` collapses ".." before the prefix check, so a crafted path cannot
  // escape `dist` and start reading the rest of the container.
  const candidate = resolve(join(root, normalize(decoded)));
  if (candidate !== root && !candidate.startsWith(root + '/') && !candidate.startsWith(root + '\\')) return null;

  if (existsSync(candidate) && statSync(candidate).isFile()) return { path: candidate, fallback: false };
  return { path: join(root, 'index.html'), fallback: true };
}

const server = createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { allow: 'GET, HEAD' });
    response.end();
    return;
  }

  // A platform health check should not depend on the bundle being readable.
  if (request.url === '/healthz') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  const target = resolveFile(request.url ?? '/');
  if (!target) {
    response.writeHead(403);
    response.end();
    return;
  }

  const ext = extname(target.path).toLowerCase();
  const headers = {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    // Asset filenames carry a content hash, so a stale copy is impossible. index.html
    // must never be cached or a deploy would not reach anyone already holding a copy.
    'cache-control': target.fallback || ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  };

  if (request.method === 'HEAD') {
    response.writeHead(200, headers);
    response.end();
    return;
  }

  const wantsGzip = /\bgzip\b/.test(request.headers['accept-encoding'] ?? '') && COMPRESSIBLE.has(ext);
  if (wantsGzip) headers['content-encoding'] = 'gzip';
  headers.vary = 'accept-encoding';

  response.writeHead(200, headers);

  const file = createReadStream(target.path);
  const done = (error) => {
    if (error) response.destroy();
  };
  if (wantsGzip) pipeline(file, createGzip(), response, done);
  else pipeline(file, response, done);
});

server.listen(port, host, () => {
  console.log(`Mini App served from ${root} on http://${host}:${port}`);
});

const stop = () => {
  server.close(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
