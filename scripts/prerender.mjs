#!/usr/bin/env node
/**
 * Prerenders the pages listed in prerender-routes.txt (one per business,
 * category, city and event). Runs after `ng build`, which prerenders the rest.
 *
 * `ng build` could do these too, but it holds every finished page in memory
 * until the end: with about 13,000 listings that ran out of memory on Amplify.
 * Here each page is written to disk as soon as it is ready, so memory stays
 * flat however many listings there are. The rendering itself is Angular's own
 * code, so the pages are the same as `ng build` would make,
 * except that listing pages don't carry their CSS inline.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BROWSER = join(ROOT, 'dist', 'apneyy-web', 'browser');
const SERVER = join(ROOT, 'dist', 'apneyy-web', 'server');
/** Routes handed to a worker at a time. */
const BATCH = 50;

if (isMainThread) await main();
else await work();

async function main() {
  const start = Date.now();
  const routes = [...new Set(
    readFileSync(join(ROOT, 'prerender-routes.txt'), 'utf8').split(/\r?\n/).map(r => r.trim()).filter(Boolean),
  )];
  const threads = Math.min(Math.max(1, availableParallelism() - 1), Math.ceil(routes.length / BATCH));
  let next = 0;
  let done = 0;

  // The first page that fails rejects, which ends the build with an error.
  await Promise.all(Array.from({ length: threads }, () => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const give = () => {
      const batch = routes.slice(next, next + BATCH);
      next += batch.length;
      worker.postMessage(batch);
    };
    worker.on('message', count => {
      if (Math.floor((done + count) / 2000) > Math.floor(done / 2000)) console.log(`[prerender] ${done + count} of ${routes.length}`);
      done += count;
      give();
    });
    worker.on('error', reject);
    worker.on('exit', code => (code ? reject(new Error(`Prerender worker stopped with code ${code}`)) : resolve()));
    give();
  })));

  if (done !== routes.length) throw new Error(`Only ${done} of ${routes.length} pages were prerendered`);
  console.log(`[prerender] ${done} pages in ${Math.round((Date.now() - start) / 1000)} s, ${threads} at a time`);
}

async function work() {
  // Angular's own page renderer. It isn't a public export, so load it by path.
  const require = createRequire(import.meta.url);
  const angularBuild = dirname(require.resolve('@angular/build/package.json'));
  const { renderPage } = require(join(angularBuild, 'src', 'utils', 'server-rendering', 'render-page.js'));

  const document = readFileSync(join(SERVER, 'index.server.html'), 'utf8');
  const outputFiles = Object.fromEntries(
    readdirSync(BROWSER).filter(f => f.endsWith('.css')).map(f => [basename(f), readFileSync(join(BROWSER, f), 'utf8')]),
  );
  const loadBundle = path => import(pathToFileURL(join(SERVER, path)).href);

  parentPort.on('message', async batch => {
    if (!batch.length) return parentPort.close();
    for (const route of batch) {
      const { content, errors } = await renderPage({
        route, serverContext: 'ssg', document, outputFiles, loadBundle,
        // Working out each page's own CSS takes longer than rendering it and adds 25 KB, too much for tens of
        // thousands of listings. Their pages load the one stylesheet all pages share.
        inlineCriticalCss: !route.startsWith('/business/'),
      });
      if (!content || errors?.length) throw new Error(`Could not prerender ${route}: ${errors?.join('; ') || 'empty page'}`);
      const dir = join(BROWSER, ...route.split('/').filter(Boolean));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'index.html'), content);
    }
    parentPort.postMessage(batch.length);
  });
}
