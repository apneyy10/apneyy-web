#!/usr/bin/env node
/**
 * Last step of `npm run build`. With APNEYY_ON_DEMAND=1 it rearranges dist/apneyy-web/browser into the layout
 * Amplify Hosting needs to run a server next to the static files:
 *
 *   static/              what the CDN serves: scripts, pictures, data and the prerendered pages
 *   compute/default/     server.mjs, which makes the other pages (server.ts)
 *   deploy-manifest.json which request goes where
 *
 * Without it the folder stays a plain static site.
 * https://docs.aws.amazon.com/amplify/hosting/userguide/ssr-deployment-specification.html
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'apneyy-web');
const SITE = join(DIST, 'browser');
/** Amplify refuses a bigger server folder. */
const SERVER_LIMIT = 220e6;

const files = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
const bytes = dir => files(dir).reduce((sum, f) => sum + statSync(join(f.parentPath, f.name)).size, 0);
const mb = n => `${Math.round(n / 1e6)} MB`;

if (process.env.APNEYY_ON_DEMAND === '1') {
  const pages = join(DIST, 'pages');
  rmSync(pages, { recursive: true, force: true });
  renameSync(SITE, pages);
  const fixed = join(SITE, 'static');
  const server = join(SITE, 'compute', 'default');
  mkdirSync(server, { recursive: true });
  renameSync(pages, fixed);

  cpSync(join(DIST, 'server'), server, { recursive: true });
  cpSync(join(fixed, 'index.csr.html'), join(server, 'index.csr.html'));
  // What pages are made from. Listings come from the API, and later parts of a category only load in the browser.
  cpSync(join(fixed, 'data'), join(server, 'data'), {
    recursive: true,
    filter: from => !/[\\/]data[\\/](b|snapshot\.json|category[\\/][^\\/.]+)$/.test(from),
  });

  const compute = { kind: 'Compute', src: 'default' };
  const forever = 'public, max-age=31536000, immutable';
  writeFileSync(
    join(SITE, 'deploy-manifest.json'),
    JSON.stringify(
      {
        version: 1,
        framework: { name: 'angular', version: JSON.parse(readFileSync(join(DIST, '..', '..', 'node_modules', '@angular', 'core', 'package.json'), 'utf8')).version },
        routes: [
          { path: '/chunk-*', target: { kind: 'Static', cacheControl: forever } },
          { path: '/*.*', target: { kind: 'Static', cacheControl: 'public, max-age=0, s-maxage=31536000' }, fallback: compute },
          { path: '/*', target: compute },
        ],
        computeResources: [{ name: 'default', runtime: 'nodejs22.x', entrypoint: 'server.mjs' }],
      },
      null,
      2,
    ),
  );

  const size = bytes(server);
  if (size > SERVER_LIMIT) throw new Error(`The server folder is ${mb(size)}; Amplify allows ${mb(SERVER_LIMIT)}`);
  console.log(`[hosting] ${files(fixed).filter(f => f.name === 'index.html').length} pages ready, ${mb(bytes(fixed))} of files; the server (${mb(size)}) makes the rest`);
}
