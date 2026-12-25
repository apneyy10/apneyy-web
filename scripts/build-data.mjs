#!/usr/bin/env node
/**
 * Builds the static directory that the public site reads.
 *
 * Runs before every build (npm "prebuild"). It reads every live
 * listing, the approved events and the settings from the Apneyy API, and writes
 * small JSON files under public/data/. Visitors browsing are then served
 * entirely by the CDN; only searching asks the API.
 *
 * Also writes public/sitemap.xml and prerender-routes.txt, the pages to prerender: one
 * per business, category and city, or with APNEYY_ON_DEMAND=1 only the main ones. The
 * server (server.ts) makes the others when somebody opens them.
 *
 * Env:
 *   SITE_URL             Canonical origin, default https://apneyy.com
 *   APNEYY_API_URL       The API to read, default `apiUrl` in src/environments/environment.ts
 *   APNEYY_ON_DEMAND=1   Prerender only the main pages; needs hosting that runs server.ts
 *   APNEYY_SAMPLE_DATA=1 Use the bundled sample businesses (preview deployments only)
 *   APNEYY_FROM_LIVE=1   Reuse the live site's published listings (local testing without the API)
 *
 * If the API can't be read the build
 * reuses the listings the live site published last time (public/data/snapshot.json).
 * If that isn't available either the build stops, so the current site stays up.
 * It never falls back to sample data on its own.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleBusinesses } from './sample-data.mjs';
import { optimizePhotos, prunePhotos } from './listing-photos.mjs';
import { compact, similarTo, slugify, tidyCity, toEntry, toPublicBusiness } from './listing-shape.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data');

const API_URL = (process.env.APNEYY_API_URL || /apiUrl: '([^']*)'/.exec(readFileSync(join(ROOT, 'src/environments/environment.ts'), 'utf8'))?.[1] || '').replace(/\/+$/, '');
const SITE_URL = (process.env.SITE_URL || 'https://apneyy.com').replace(/\/+$/, '');
const USE_SAMPLE = process.env.APNEYY_SAMPLE_DATA === '1';
const ON_DEMAND = process.env.APNEYY_ON_DEMAND === '1' && !USE_SAMPLE;

/** With APNEYY_ON_DEMAND: how many pages of each kind are still made by the build. */
const PREBUILT = { businesses: 4000, cities: 1000, cityCategories: 1000 };

async function api(path) {
  if (!API_URL) throw new Error('apiUrl is not set in src/environments/environment.ts');
  const res = await fetch(API_URL + path, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function fetchVerifiedBusinesses() {
  const all = [];
  let after = '';
  do {
    const page = await api(`/public/businesses?limit=500${after && `&after=${encodeURIComponent(after)}`}`);
    all.push(...page.items);
    after = page.next || '';
  } while (after);
  return all;
}

/**
 * Approved community events that haven't ended. The Events page keeps
 * itself current, so this snapshot only gives it a fast, prerendered first view.
 * Never fails the build.
 */
async function fetchEvents() {
  try {
    const { items } = await api('/public/events');
    const now = Date.now();
    const s = v => (typeof v === 'string' ? v : '');
    const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return items
      .filter(e => e.startAt && e.endAt && Date.parse(e.endAt) >= now)
      .map(e => {
        const v = e.venue || {};
        const o = e.organizer || {};
        return {
          id: e.id,
          title: s(e.title),
          description: s(e.description),
          category: s(e.category) || 'other',
          startAt: e.startAt,
          endAt: e.endAt,
          timezone: s(e.timezone) || 'America/New_York',
          venue: { name: s(v.name), line1: s(v.line1), city: s(v.city), state: s(v.state), postalCode: s(v.postalCode), lat: n(v.lat), lng: n(v.lng) },
          photo: s(e.photo),
          organizer: { name: s(o.name), phone: s(o.phone), email: s(o.email), website: s(o.website) },
          price: s(e.price),
          ticketUrl: s(e.ticketUrl),
          status: 'verified',
          statusNote: '',
          source: e.source === 'staff' ? 'staff' : 'member',
          submittedBy: '',
          submitterName: '',
        };
      })
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  } catch (e) {
    console.warn(`[data] events not read (${e.message}); the Events page will load them live.`);
    return [];
  }
}

/** The category list and the show/hide switches admins set in the support portal. */
async function fetchSettings() {
  try {
    const { catalog, siteFeatures } = await api('/public/settings');
    return { catalog, features: siteFeatures?.web ?? null };
  } catch (e) {
    console.warn(`[data] settings not read (${e.message}); using built-in categories and default sections.`);
    return { catalog: null, features: null };
  }
}

/**
 * If the API can't be read, rebuild from the copy the live site published last
 * time, so the site keeps its listings instead of failing or
 * falling back to sample data.
 */
async function fetchPublishedSnapshot() {
  const get = async path => {
    const r = await fetch(`${SITE_URL}/data/${path}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error(`${path}: HTTP ${r.status}`);
    return r.json();
  };
  const snap = await get('snapshot.json');
  if (snap.sample || !Array.isArray(snap.businesses) || !snap.businesses.length) throw new Error('snapshot.json has no real listings');
  return snap;
}

/**
 * The listings whose pages the build makes: those with content of their own (photos, a description, hours,
 * reviews), then those in the biggest cities. Plus any the server can't make.
 */
function mainListings(businesses, cityMap, ownSlugs) {
  const content = b => [b.photos.length, b.logo, b.description, b.openingHours, b.rating, b.featuredItems.length].filter(Boolean).length;
  const ranked = businesses
    .map(b => ({ b, content: content(b), city: cityMap.get(b.cityKey).count }))
    .sort((x, y) => y.content - x.content || y.city - x.city)
    .map(x => x.b);
  return ranked.filter((b, i) => i < PREBUILT.businesses || ownSlugs.has(b.slug));
}

/**
 * Finds the listings around one, so that looking for similar ones doesn't go through the whole directory each
 * time. Everything within about 60 miles is in the 3 x 3 squares of one degree around it.
 */
function neighbours(entries) {
  const squares = new Map();
  const key = (lat, lng) => `${Math.floor(lat)}/${Math.floor(lng)}`;
  for (const e of entries) {
    if (e.lat == null || e.lng == null) continue;
    const k = key(e.lat, e.lng);
    if (!squares.has(k)) squares.set(k, []);
    squares.get(k).push(e);
  }
  return ({ category, address: { lat, lng } }) => {
    if (lat == null || lng == null) return entries;
    const near = [-1, 0, 1].flatMap(y => [-1, 0, 1].flatMap(x => squares.get(key(lat + y, lng + x)) ?? []));
    // Too few of its kind nearby (itself included): look everywhere.
    return near.filter(e => e.category === category).length > 8 ? near : entries;
  };
}

const compactAll = list => list.map(compact);

/** Listings per category data file. Big categories are split so a page never downloads thousands at once. */
const CATEGORY_CHUNK = 120;

const xmlEscape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function write(rel, data) {
  const file = join(OUT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data));
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
/**
 * Listings saved without map coordinates get them from the free US Census geocoder,
 * so "Use my current location" can sort them by distance. Never fails the build.
 */
const CA_PROVINCES = new Set(['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT']);

async function geocodeMissing(businesses) {
  // The Census geocoder only knows US addresses.
  const todo = businesses.filter(b => (b.address.lat == null || b.address.lng == null) && b.address.line1 && !CA_PROVINCES.has(b.address.state));
  let done = 0;
  const one = async b => {
    const a = b.address;
    const q = [a.line1, a.city, `${a.state} ${a.postalCode}`.trim()].filter(Boolean).join(', ');
    const url = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(q)}`;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return;
      const m = (await r.json())?.result?.addressMatches?.[0]?.coordinates;
      if (typeof m?.x === 'number' && typeof m?.y === 'number') {
        a.lat = +m.y.toFixed(5);
        a.lng = +m.x.toFixed(5);
        done++;
      }
    } catch {
      /* offline or slow: leave it without coordinates */
    }
  };
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
  if (todo.length) console.log(`[data] geocoded ${done}/${todo.length} listings without coordinates`);
}

async function main() {
  let raw = [];
  let catalog = null;
  let features = null;
  let events = [];
  let source = 'api';
  let published = null;

  if (USE_SAMPLE) {
    raw = sampleBusinesses();
    source = 'sample';
  } else if (process.env.APNEYY_RAW_FILE) {
    // Local testing only: raw business documents from a JSON file.
    raw = JSON.parse(readFileSync(process.env.APNEYY_RAW_FILE, 'utf8'));
    source = 'file';
  } else if (process.env.APNEYY_FROM_LIVE === '1') {
    // Local testing only: reuse what the live site published, without the API.
    published = await fetchPublishedSnapshot();
    ({ catalog, features } = published);
    source = 'published';
  } else {
    try {
      [raw, { catalog, features }, events] = await Promise.all([fetchVerifiedBusinesses(), fetchSettings(), fetchEvents()]);
    } catch (e) {
      console.warn(`[data] Could not read businesses: ${e.message.replace(/\.+$/, "")}.`);
      try {
        published = await fetchPublishedSnapshot();
        ({ catalog, features } = published);
        source = 'published';
        console.warn(`[data] Using the ${published.businesses.length} listings the live site published last time (${SITE_URL}).`);
      } catch (e2) {
        // Failing keeps the current deployment live. Never ship sample data by accident:
        // that is what replaced all real listings when the database quota ran out.
        console.error(`[data] Live site snapshot not available either (${e2.message}). Stopping the build so the current site stays up.`);
        process.exit(1);
      }
    }
    if (!raw.length && !published) {
      console.error('[data] The API returned no verified businesses. Stopping the build so the current site stays up. Use APNEYY_SAMPLE_DATA=1 for a preview with sample data.');
      process.exit(1);
    }
  }

  const businesses = published
    ? published.businesses
        .filter(b => b?.name && b.address?.city && b.address?.state)
        .map(b => {
          const city = tidyCity(b.address.city);
          return { ...b, address: { ...b.address, city }, cityKey: `${b.address.state.toLowerCase()}/${slugify(city)}` };
        })
    : raw.map(toPublicBusiness).filter(b => b.name && b.address.city && b.address.state);
  if (source === 'api') await geocodeMissing(businesses);
  const photoKeys = await optimizePhotos(businesses, ROOT);
  if (process.env.APNEYY_PRUNE_PHOTOS === '1' && source === 'api') console.log(`[photos] pruned ${prunePhotos(photoKeys, ROOT)} unused files`);

  // Two listings can't share a URL.
  const seen = new Set();
  for (const b of businesses) {
    if (seen.has(b.slug)) b.slug = `${b.slug}-${b.id.slice(0, 5).toLowerCase()}`;
    seen.add(b.slug);
  }
  // The API doesn't know these addresses, so the server can't make their pages.
  const ownSlugs = new Set(published ? (published.ownSlugs ?? []) : businesses.map(b => b.slug));
  if (!published) for (const r of raw) ownSlugs.delete(r.slug);

  businesses.sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
  const entries = businesses.map(toEntry);

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const generatedAt = new Date().toISOString();
  const sample = source === 'sample';

  // Cities
  const cityMap = new Map();
  for (const e of entries) {
    const c = cityMap.get(e.cityKey) || { key: e.cityKey, city: e.city, state: e.state, count: 0, categories: {} };
    c.count++;
    for (const cat of [e.category, ...e.extraCategories]) c.categories[cat] = (c.categories[cat] || 0) + 1;
    cityMap.set(e.cityKey, c);
  }
  const cities = [...cityMap.values()].sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));

  // Categories, languages
  const categoryCounts = {};
  const languageCounts = {};
  for (const e of entries) {
    for (const cat of [e.category, ...e.extraCategories]) categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    for (const l of e.languages) languageCounts[l] = (languageCounts[l] || 0) + 1;
  }

  write('catalog.json', { items: catalog });
  // Only read by the next build, as its fallback when the API can't be read.
  if (!sample) write('snapshot.json', { generatedAt, sample, businesses, ownSlugs: [...ownSlugs], catalog, features });
  // Which search filters any listing can match. The site leaves the others out, since they would only ever find nothing.
  const used = key => [...new Set(entries.flatMap(e => e[key]))].sort();
  write('features.json', {
    web: features,
    filters: { languages: used('languages'), dietary: used('dietary'), services: used('services'), hours: entries.some(e => e.hours) },
  });
  write('events.json', { generatedAt, events });
  write('cities.json', { cities: cities.map(({ categories, ...c }) => c) });
  write('home.json', {
    generatedAt,
    sample,
    total: entries.length,
    newest: compactAll(entries.slice(0, 12)),
    cities: cities.slice(0, 12).map(({ categories, ...c }) => c),
    cityCount: cities.length,
    categoryCounts,
    languageCounts,
  });

  const prebuilt = ON_DEMAND ? mainListings(businesses, cityMap, ownSlugs) : businesses;
  const around = neighbours(entries);
  for (const b of prebuilt) {
    write(`b/${b.slug}.json`, { business: b, similar: compactAll(similarTo(b, around(b))), sample });
  }
  for (const id of Object.keys(categoryCounts)) {
    const list = entries.filter(e => e.category === id || e.extraCategories.includes(id));
    const cityCounts = {};
    for (const e of list) cityCounts[e.cityKey] = (cityCounts[e.cityKey] || 0) + 1;
    // The page file holds only the first chunk; the rest load as the shopper scrolls.
    const pages = Math.max(1, Math.ceil(list.length / CATEGORY_CHUNK));
    for (let n = 2; n <= pages; n++) {
      write(`category/${id}/${n}.json`, { entries: compactAll(list.slice((n - 1) * CATEGORY_CHUNK, n * CATEGORY_CHUNK)) });
    }
    write(`category/${id}.json`, {
      id,
      total: list.length,
      pages,
      entries: compactAll(list.slice(0, CATEGORY_CHUNK)),
      cities: Object.entries(cityCounts)
        .map(([key, count]) => ({ ...cityMap.get(key), count, categories: undefined }))
        .sort((a, b) => b.count - a.count),
      sample,
    });
  }
  const byCity = new Map(cities.map(c => [c.key, []]));
  for (const e of entries) byCity.get(e.cityKey).push(e);
  for (const c of cities) {
    write(`city/${c.key.replace('/', '-')}.json`, {
      city: c.city,
      state: c.state,
      key: c.key,
      categoryCounts: c.categories,
      entries: compactAll(byCity.get(c.key)),
      sample,
    });
  }

  // City + category pages ("Restaurants in Edison, NJ"). Same rule as
  // cityCategoryIndexable() in src/app/core/seo/category-names.ts.
  const cityCategoryPages = [];
  for (const c of cities) {
    const ids = Object.keys(c.categories);
    if (ids.length < 2) continue;
    for (const id of ids) if (c.categories[id] >= 2) cityCategoryPages.push(`/city/${c.key}/${id}`);
  }

  // Prerender routes. Static pages are discovered from the router. Cities come biggest first.
  const routes = [
    ...prebuilt.map(b => `/business/${b.slug}`),
    ...Object.keys(categoryCounts).map(id => `/category/${id}`),
    ...cities.slice(0, ON_DEMAND ? PREBUILT.cities : undefined).map(c => `/city/${c.key}`),
    ...cityCategoryPages.slice(0, ON_DEMAND ? PREBUILT.cityCategories : undefined),
    ...events.map(e => `/events/${e.id}`),
  ];
  writeFileSync(join(ROOT, 'prerender-routes.txt'), routes.join('\n') + '\n');

  // Sitemaps. Pages are listed at the trailing-slash URL the host serves
  // (Amplify 301s /about to /about/), matching each page's canonical tag.
  // sitemap.xml is an index; each child file stays under the 50,000-URL limit
  // so this keeps working with millions of listings. Sample data is never indexed.
  const today = generatedAt.slice(0, 10);
  const page = p => (p === '/' ? '/' : p.replace(/\/+$/, '') + '/');
  const day = t => (t ? new Date(t).toISOString().slice(0, 10) : today);
  const sitemaps = {
    pages: ['/', '/search', '/categories', '/cities', '/events', '/about', '/terms', '/privacy', '/review-guidelines', '/business-terms', '/data-sources'].map(loc => ({ loc })),
    places: [],
    events: [],
    businesses: [],
  };
  if (!sample) {
    for (const id of Object.keys(categoryCounts)) sitemaps.places.push({ loc: `/category/${id}` });
    for (const c of cities) sitemaps.places.push({ loc: `/city/${c.key}` });
    for (const loc of cityCategoryPages) sitemaps.places.push({ loc });
    for (const e of events) sitemaps.events.push({ loc: `/events/${e.id}`, lastmod: day(e.updatedAt) });
    for (const b of businesses) sitemaps.businesses.push({ loc: `/business/${b.slug}`, lastmod: day(b.updatedAt), image: b.photos?.[0] });
  }
  const CHUNK = 40000;
  const files = [];
  for (const old of readdirSync(join(ROOT, 'public'))) if (/^sitemap-.*\.xml$/.test(old)) rmSync(join(ROOT, 'public', old));
  for (const [name, urls] of Object.entries(sitemaps)) {
    for (let i = 0; i * CHUNK < Math.max(urls.length, 1) && urls.length; i++) {
      const part = urls.slice(i * CHUNK, (i + 1) * CHUNK);
      const file = `sitemap-${name}${urls.length > CHUNK ? '-' + (i + 1) : ''}.xml`;
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
        part
          .map(u => {
            const img = u.image ? `<image:image><image:loc>${xmlEscape(u.image.startsWith('/') ? SITE_URL + u.image : u.image)}</image:loc></image:image>` : '';
            return `  <url><loc>${xmlEscape(SITE_URL + page(u.loc))}</loc><lastmod>${u.lastmod || today}</lastmod>${img}</url>`;
          })
          .join('\n') +
        '\n</urlset>\n';
      writeFileSync(join(ROOT, 'public', file), xml);
      files.push(file);
    }
  }
  writeFileSync(
    join(ROOT, 'public', 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      files.map(f => `  <sitemap><loc>${xmlEscape(`${SITE_URL}/${f}`)}</loc><lastmod>${today}</lastmod></sitemap>`).join('\n') +
      '\n</sitemapindex>\n'
  );
  writeFileSync(
    join(ROOT, 'public', 'robots.txt'),
    sample ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /account\nDisallow: /profile\nDisallow: /saved\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  );

  // The app reads the canonical origin from here.
  writeFileSync(
    join(ROOT, 'src', 'environments', 'site.generated.ts'),
    `// Written by scripts/build-data.mjs. Do not edit.\nexport const SITE = { url: ${JSON.stringify(SITE_URL)}, sample: ${sample}, generatedAt: ${JSON.stringify(generatedAt)}, canada: ${businesses.some(b => CA_PROVINCES.has(b.address.state))} };\n`
  );

  console.log(`[data] ${source}: ${businesses.length} businesses, ${cities.length} cities, ${Object.keys(categoryCounts).length} categories, ${events.length} events -> public/data (${routes.length} prerender routes)`);
}

main().catch(e => {
  console.error('[data] failed:', e);
  process.exit(1);
});
