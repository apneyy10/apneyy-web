/**
 * Makes the pages the build didn't: a business, city or category page is rendered when somebody first opens
 * it, and the CDN keeps it for the next visitors. Runs next to the static files on Amplify Hosting
 * (scripts/hosting.mjs puts the two together) and only when the build was made with APNEYY_ON_DEMAND=1.
 */
import { CommonEngine } from '@angular/ssr';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compact, similarTo, toPublicBusiness } from './scripts/listing-shape.mjs';
import { routes } from './src/app/app.routes';
import { DATA_READER, type DataReader } from './src/app/core/data/server-data.backend';
import type { BusinessData, DirectoryEntry } from './src/app/core/models/directory.model';
import { expandEntries } from './src/app/core/util/entry.util';
import { environment } from './src/environments/environment';
import { SITE } from './src/environments/site.generated';
import bootstrap from './src/main.server';

const HERE = dirname(fileURLToPath(import.meta.url));
const API_URL = (process.env['APNEYY_API_URL'] || environment.apiUrl).replace(/\/+$/, '');

/**
 * How long the CDN keeps an answer. A new deployment empties it, so after an edit is published the page is made again.
 * Past that time it still answers with the old copy while it fetches a new one.
 */
const KEEP = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800';
/** The page is fine but something small is missing: try again soon. */
const KEEP_BRIEFLY = 'public, max-age=0, s-maxage=300';
/** Short, so a listing approved a minute ago can be opened. */
const KEEP_MISSING = 'public, max-age=0, s-maxage=60';

const engine = new CommonEngine();
const template = readFileSync(join(HERE, 'index.server.html'), 'utf8');
/** The empty page the browser fills in by itself. */
const shell = readFileSync(join(HERE, 'index.csr.html'), 'utf8');

/** Pages without a parameter that don't need a sign-in, such as /about. */
const plainPages = new Set(routes.filter(r => r.loadComponent && !r.canActivate && !/[:*]/.test(r.path!)).map(r => `/${r.path}`));
const memberPages = new Set(routes.filter(r => r.canActivate).map(r => `/${r.path}`));

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

/** Files used by every page are read once. */
const kept = new Map<string, unknown>();

const fromFile: DataReader = path => {
  if (kept.has(path)) return kept.get(path);
  const file = join(HERE, path);
  if (!existsSync(file)) return undefined;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (path === '/data/catalog.json' || path === '/data/features.json') kept.set(path, data);
  return data;
};

/** Null when the API says there is no such thing. Tries again when it is busy, as when a search engine opens many pages at once. */
async function api<T>(path: string): Promise<T | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(API_URL + path, { signal: AbortSignal.timeout(8000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise(r => setTimeout(r, 250 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

/** The same content as the /data/b file the build writes for a listing. */
async function loadBusiness(slug: string): Promise<{ data: BusinessData; complete: boolean } | null> {
  const raw = await api<object>(`/public/businesses/by-slug/${encodeURIComponent(slug)}`);
  if (!raw) return null;
  const business = toPublicBusiness(raw);
  if (!business.name || !business.address.city || !business.address.state) return null;
  const { lat, lng, city, state } = business.address;
  const near: Record<string, string> = lat != null && lng != null ? { sort: 'distance', lat: String(lat), lng: String(lng) } : { where: `${city}, ${state}` };
  let entries: DirectoryEntry[] = [];
  let complete = true;
  try {
    const found = await api<{ items: Partial<DirectoryEntry>[] }>(`/public/search?${new URLSearchParams({ cat: business.category, limit: '24', ...near })}`);
    entries = expandEntries(found?.items);
  } catch (e) {
    complete = false;
    console.error(`No similar listings for ${slug}: ${(e as Error).message}`);
  }
  business.rating = entries.find(e => e.id === business.id)?.rating ?? null;
  return { data: { business, similar: similarTo(business, entries).map(compact) as DirectoryEntry[], sample: false }, complete };
}

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------
interface Answer {
  status: number;
  body: string;
  cache: string;
  type?: string;
  location?: string;
}

const JSON_TYPE = 'application/json; charset=utf-8';

const missing: Answer = { status: 404, body: shell, cache: KEEP_MISSING };

async function render(path: string, reader: DataReader = fromFile, cache = KEEP): Promise<Answer> {
  const body = await engine.render({
    bootstrap,
    document: template,
    url: SITE.url + path,
    // The stylesheet is small; picking out the part each page needs would take longer than loading it.
    inlineCriticalCss: false,
    providers: [{ provide: DATA_READER, useValue: reader }],
  });
  // Everything rendered here exists. Never let the CDN keep a "not found" page for it.
  if (body.includes('content="noindex') && path.startsWith('/business/')) throw new Error(`${path} came out as not found`);
  return { status: 200, body, cache };
}

async function answer(rawUrl: string): Promise<Answer> {
  const [rawPath, query] = rawUrl.split(/\?(.*)/s);
  let path: string;
  try {
    path = decodeURIComponent(rawPath).replace(/\/{2,}/g, '/');
  } catch {
    return missing;
  }

  // A listing opened from within the site: the browser asks only for its data.
  const file = /^\/data\/b\/([^/]+)\.json$/.exec(path);
  if (file) {
    const found = await loadBusiness(file[1]);
    if (!found) return { status: 404, body: 'null', cache: KEEP_MISSING, type: JSON_TYPE };
    return { status: 200, body: JSON.stringify(found.data), cache: found.complete ? KEEP : KEEP_BRIEFLY, type: JSON_TYPE };
  }

  // The hosting rules ask for a page as /about/index.html, to find the static file first.
  path = path.replace(/\/index\.html$/, '/');
  if (/\.[^/]*$/.test(path)) return { status: 404, body: 'Not found', cache: KEEP_MISSING, type: 'text/plain; charset=utf-8' };
  if (!path.endsWith('/')) {
    // Every page has one address, the one in its canonical tag.
    const location = path.split('/').map(encodeURIComponent).join('/') + '/' + (query ? `?${query}` : '');
    return { status: 301, body: '', cache: KEEP, location };
  }
  path = path === '/' ? path : path.slice(0, -1);

  const business = /^\/business\/([^/]+)$/.exec(path);
  if (business) {
    const found = await loadBusiness(business[1]);
    if (!found) return missing;
    const own = `/data/b/${business[1]}.json`;
    return render(`/business/${encodeURIComponent(business[1])}`, p => (p === own ? found.data : fromFile(p)), found.complete ? KEEP : KEEP_BRIEFLY);
  }

  const category = /^\/category\/([\w-]+)$/.exec(path);
  if (category) return fromFile(`/data/category/${category[1]}.json`) ? render(path) : missing;

  const city = /^\/city\/([a-z]{2})\/([^/]+)(?:\/([\w-]+))?$/.exec(path);
  if (city) {
    const data = fromFile(`/data/city/${city[1]}-${city[2]}.json`) as { categoryCounts: Record<string, number> } | undefined;
    if (!data || (city[3] && !data.categoryCounts[city[3]])) return missing;
    return render(path.split('/').map(encodeURIComponent).join('/'));
  }

  if (plainPages.has(path)) return render(path);
  if (memberPages.has(path)) return { status: 200, body: shell, cache: KEEP };
  return missing;
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let a: Answer;
  try {
    a = await answer(req.url ?? '/');
  } catch (e) {
    // Search engines come back later after a 503; people still get the page, filled in by their browser.
    console.error(`${req.url}: ${(e as Error).stack}`);
    a = { status: 503, body: shell, cache: 'no-store' };
    res.setHeader('Retry-After', '120');
  }
  if (a.location) res.setHeader('Location', a.location);
  res.writeHead(a.status, { 'Content-Type': a.type ?? 'text/html; charset=utf-8', 'Cache-Control': a.cache, 'Content-Length': Buffer.byteLength(a.body) });
  res.end(req.method === 'HEAD' ? undefined : a.body);
}

const port = Number(process.env['PORT']) || 3000;
createServer((req, res) => void handle(req, res)).listen(port, () => console.log(`Listening on port ${port}`));
