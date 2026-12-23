#!/usr/bin/env node
/**
 * Builds the static directory that the public site reads instead of Firestore.
 *
 * Runs before every build (npm "prebuild"). It makes one paged REST query for
 * businesses with status == 'verified' plus one read of categories/catalog, and
 * writes small JSON files under public/data/. Visitors browsing, searching and
 * filtering then cost zero Firestore reads; the CDN serves everything.
 *
 * Also writes public/sitemap.xml and prerender-routes.txt (one prerendered page
 * per business, category and city).
 *
 * Env:
 *   SITE_URL             Canonical origin, default https://apneyy.com
 *   APNEYY_SAMPLE_DATA=1 Use the bundled sample businesses (preview deployments only)
 *   APNEYY_FROM_LIVE=1   Reuse the live site's published listings (local testing, no Firestore reads)
 *
 * If Firestore can't be read (e.g. the free daily read quota is used up) the build
 * reuses the listings the live site published last time (public/data/snapshot.json).
 * If that isn't available either the build stops, so the current site stays up.
 * It never falls back to sample data on its own.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleBusinesses } from './sample-data.mjs';
import { optimizePhotos, prunePhotos } from './listing-photos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data');

const PROJECT_ID = 'apneyy-5cb5d';
const API_KEY = 'AIzaSyAB-RwsOZVsIBSPL1MY43yuT4YLyxQ405E';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const SITE_URL = (process.env.SITE_URL || 'https://apneyy.com').replace(/\/+$/, '');
const USE_SAMPLE = process.env.APNEYY_SAMPLE_DATA === '1';
const PAGE_SIZE = 300;

// ---------------------------------------------------------------------------
// Firestore REST decoding
// ---------------------------------------------------------------------------
function decodeValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return { lat: v.geoPointValue.latitude, lng: v.geoPointValue.longitude };
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  return null;
}

function decodeFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) out[k] = decodeValue(v);
  return out;
}

async function fetchJson(url, init) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body?.error?.message || body?.[0]?.error?.message || res.statusText;
    const err = new Error(`${res.status} ${msg}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

async function fetchVerifiedBusinesses() {
  const all = [];
  let last = null;
  for (;;) {
    const structuredQuery = {
      from: [{ collectionId: 'businesses' }],
      where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'verified' } } },
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: PAGE_SIZE,
    };
    if (last) structuredQuery.startAt = { values: [{ referenceValue: last }], before: false };
    const rows = await fetchJson(`${BASE}:runQuery?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
    });
    const docs = rows.filter(r => r.document).map(r => r.document);
    for (const d of docs) {
      all.push({ id: d.name.split('/').pop(), ...decodeFields(d.fields || {}), _updateTime: d.updateTime });
    }
    if (docs.length < PAGE_SIZE) break;
    last = docs[docs.length - 1].name;
  }
  return all;
}

/**
 * Approved community events that haven't ended. The Events page also listens
 * live, so this snapshot only gives it a fast, prerendered first view.
 * Never fails the build (before the events rules are deployed this is a 403).
 */
async function fetchEvents() {
  try {
    const rows = await fetchJson(`${BASE}:runQuery?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'events' }],
          where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'verified' } } },
          limit: 500,
        },
      }),
    });
    const now = Date.now();
    const s = v => (typeof v === 'string' ? v : '');
    const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return rows
      .filter(r => r.document)
      .map(r => ({ id: r.document.name.split('/').pop(), ...decodeFields(r.document.fields || {}) }))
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

/** Show/hide switches the admin portal saves in categories/siteFeatures. */
async function fetchFeatures() {
  try {
    const doc = await fetchJson(`${BASE}/categories/siteFeatures?key=${API_KEY}`);
    const data = decodeFields(doc.fields || {});
    return data.web && typeof data.web === 'object' ? data.web : null;
  } catch (e) {
    if (e.status !== 404) console.warn(`[data] categories/siteFeatures not read (${e.message}); using default sections.`);
    return null;
  }
}

async function fetchCatalog() {
  try {
    const doc = await fetchJson(`${BASE}/categories/catalog?key=${API_KEY}`);
    const data = decodeFields(doc.fields || {});
    return Array.isArray(data.items) ? data.items : null;
  } catch (e) {
    if (e.status !== 404) console.warn(`[data] categories/catalog not read (${e.message}); using built-in categories.`);
    return null;
  }
}

/**
 * Every build reads each verified listing once (about 6,000 reads). If Firestore
 * refuses (daily quota used up, outage), rebuild from the copy the live site
 * published last time, so the site keeps its listings instead of failing or
 * falling back to sample data.
 */
async function fetchPublishedSnapshot() {
  const get = async path => {
    const r = await fetch(`${SITE_URL}/data/${path}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error(`${path}: HTTP ${r.status}`);
    return r.json();
  };
  try {
    const snap = await get('snapshot.json');
    if (!snap.sample && Array.isArray(snap.businesses) && snap.businesses.length) return snap;
  } catch {
    /* older deployments have no snapshot.json; rebuild it from the per-business files */
  }
  const dir = await get('directory.json');
  if (dir.sample) throw new Error('the live site is showing sample data');
  const slugs = (dir.entries || []).map(e => e.slug).filter(Boolean);
  if (!slugs.length) throw new Error('published directory is empty');
  const [catalog, features] = await Promise.all([get('catalog.json').catch(() => null), get('features.json').catch(() => null)]);
  const businesses = [];
  for (let i = 0; i < slugs.length; i += 32) {
    const part = await Promise.all(slugs.slice(i, i + 32).map(s => get(`b/${encodeURIComponent(s)}.json`).then(d => d.business).catch(() => null)));
    businesses.push(...part.filter(Boolean));
  }
  if (businesses.length < slugs.length * 0.95) throw new Error(`only ${businesses.length}/${slugs.length} published listings could be read`);
  return { businesses, catalog: catalog?.items ?? null, features: features?.web ?? null };
}

// ---------------------------------------------------------------------------
// Shaping
// ---------------------------------------------------------------------------
const str = v => (typeof v === 'string' ? v.trim() : '');
const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : []);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function slugify(s) {
  return str(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function cleanHours(h) {
  if (!h || typeof h !== 'object') return null;
  const out = {};
  let any = false;
  for (const d of WEEKDAYS) {
    const day = h[d];
    const ranges = Array.isArray(day?.ranges)
      ? day.ranges.filter(r => /^\d\d:\d\d$/.test(r?.open) && /^\d\d:\d\d$/.test(r?.close)).map(r => ({ open: r.open, close: r.close }))
      : [];
    out[d] = { isOpen: !!day?.isOpen && ranges.length > 0, ranges };
    if (out[d].isOpen) any = true;
  }
  return any ? out : null;
}

function toMillis(v) {
  if (!v) return 0;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

function cleanLinks(o) {
  const out = {};
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (str(v)) out[k] = str(v);
  return out;
}

function cleanLanguageLine(l) {
  if (!l || typeof l !== 'object' || !str(l.text) || !str(l.language)) return null;
  return { language: str(l.language), text: str(l.text), english: str(l.english) };
}

/** The public shape of a business. Never includes owner, compliance or audit fields. */
function toPublicBusiness(raw) {
  const a = raw.address || {};
  const city = str(a.city);
  const state = str(a.state).toUpperCase();
  const slug = slugify(raw.slug) || raw.id;
  return {
    id: raw.id,
    slug,
    name: str(raw.name),
    nameNative: str(raw.nameNative),
    category: str(raw.category) || 'other_service',
    additionalCategories: arr(raw.additionalCategories).filter(c => c !== str(raw.category)).slice(0, 3),
    connections: arr(raw.indianConnection),
    cuisines: arr(raw.cuisines),
    dietary: arr(raw.dietary),
    services: arr(raw.services),
    amenities: arr(raw.amenities),
    tags: arr(raw.tags).slice(0, 20),
    languages: arr(raw.languagesSpoken),
    languageLine: cleanLanguageLine(raw.languageLine),
    description: str(raw.description),
    phone: str(raw.phone),
    phoneDisplay: str(raw.phoneDisplay) || str(raw.phone),
    email: str(raw.email),
    website: str(raw.website),
    menuUrl: str(raw.menuUrl),
    orderingLinks: cleanLinks(raw.orderingLinks),
    socialLinks: cleanLinks(raw.socialLinks),
    // Service-area businesses keep their street private.
    hideAddress: raw.hideAddress === true,
    serviceArea: raw.hideAddress === true ? str(raw.serviceArea) : '',
    address: {
      line1: raw.hideAddress === true ? '' : str(a.line1),
      line2: raw.hideAddress === true ? '' : str(a.line2),
      city,
      state,
      postalCode: str(a.postalCode),
      timezone: str(a.timezone) || 'America/New_York',
      lat: num(a.lat),
      lng: num(a.lng),
    },
    openingHours: cleanHours(raw.openingHours),
    priceRange: str(raw.priceRange),
    paymentMethods: arr(raw.paymentMethods),
    featuredItems: (Array.isArray(raw.featuredItems) ? raw.featuredItems : [])
      .filter(i => str(i?.name))
      .slice(0, 12)
      .map(i => ({ name: str(i.name), price: str(i.price), description: str(i.description), isVeg: !!i.isVeg })),
    photos: arr(raw.photos).slice(0, 10),
    logo: str(raw.logo),
    licenseNumber: str(raw.licenseNumber),
    createdAt: toMillis(raw.createdAt),
    updatedAt: toMillis(raw.updatedAt) || toMillis(raw._updateTime),
    cityKey: `${state.toLowerCase()}/${slugify(city)}`,
  };
}

/** The compact card shape used by search, lists and carousels. */
function toEntry(b) {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    nameNative: b.nameNative,
    category: b.category,
    extraCategories: b.additionalCategories,
    city: b.address.city,
    state: b.address.state,
    postalCode: b.address.postalCode,
    cityKey: b.cityKey,
    tags: b.tags.slice(0, 8),
    languages: b.languages,
    dietary: b.dietary,
    cuisines: b.cuisines,
    services: b.services,
    connections: b.connections,
    priceRange: b.priceRange,
    photo: b.photos[0] || '',
    logo: b.logo,
    summary: b.description.length > 160 ? b.description.slice(0, 157).replace(/\s+\S*$/, '') + '…' : b.description,
    hours: b.openingHours,
    timezone: b.address.timezone,
    lat: b.address.lat,
    lng: b.address.lng,
    createdAt: b.createdAt,
  };
}

function distanceKm(a, b) {
  if (a.lat == null || b.lat == null) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Up to 8 related businesses: same category nearby first, then same city. */
function similarTo(b, entries) {
  const me = { lat: b.address.lat, lng: b.address.lng };
  return entries
    .filter(e => e.id !== b.id)
    .map(e => {
      let score = 0;
      if (e.category === b.category) score += 10;
      if (e.cityKey === b.cityKey) score += 6;
      else if (e.state === b.address.state) score += 2;
      const d = distanceKm(me, e);
      if (d != null) score += Math.max(0, 5 - d / 10);
      score += e.tags.filter(t => b.tags.includes(t)).length;
      return { e, score };
    })
    .filter(x => x.score >= 6)
    .sort((x, y) => y.score - x.score)
    .slice(0, 8)
    .map(x => x.e);
}

/**
 * Lists repeat thousands of entries, so they're written without empty fields
 * (src/app/core/util/entry.util.ts puts the defaults back in the browser).
 */
function compact(e) {
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    if (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length)) continue;
    if (k === 'timezone' && (!e.hours || v === 'America/New_York')) continue;
    if (k === 'cityKey') continue; // rebuilt from state + city
    out[k] = typeof v === 'number' && (k === 'lat' || k === 'lng') ? Math.round(v * 1e4) / 1e4 : v;
  }
  return out;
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
  let source = 'firestore';
  let published = null;

  if (USE_SAMPLE) {
    raw = sampleBusinesses();
    source = 'sample';
  } else if (process.env.APNEYY_RAW_FILE) {
    // Local testing only: raw business documents from a JSON file.
    raw = JSON.parse(readFileSync(process.env.APNEYY_RAW_FILE, 'utf8'));
    source = 'file';
  } else if (process.env.APNEYY_FROM_LIVE === '1') {
    // Local testing only: reuse what the live site published, without Firestore reads.
    published = await fetchPublishedSnapshot();
    ({ catalog, features } = published);
    source = 'published';
  } else {
    try {
      [raw, catalog, features, events] = await Promise.all([fetchVerifiedBusinesses(), fetchCatalog(), fetchFeatures(), fetchEvents()]);
    } catch (e) {
      const hint = e.status === 403 ? ' Deploy firestore.rules from apneyy-admin so verified listings are publicly readable.' : '';
      console.warn(`[data] Could not read businesses: ${e.message.replace(/\.+$/, "")}.${hint}`);
      try {
        published = await fetchPublishedSnapshot();
        ({ catalog, features } = published);
        source = 'published';
        console.warn(`[data] Using the ${published.businesses.length} listings the live site published last time (${SITE_URL}).`);
      } catch (e2) {
        // Failing keeps the current deployment live. Never ship sample data by accident:
        // that is what replaced all real listings when the Firestore quota ran out.
        console.error(`[data] Live site snapshot not available either (${e2.message}). Stopping the build so the current site stays up.`);
        process.exit(1);
      }
    }
    if (!raw.length && !published) {
      console.error('[data] Firestore returned no verified businesses. Stopping the build so the current site stays up. Use APNEYY_SAMPLE_DATA=1 for a preview with sample data.');
      process.exit(1);
    }
  }

  const businesses = published
    ? published.businesses.filter(b => b?.name && b.address?.city && b.address?.state)
    : raw.map(toPublicBusiness).filter(b => b.name && b.address.city && b.address.state);
  if (source === 'firestore') await geocodeMissing(businesses);
  const photoKeys = await optimizePhotos(businesses, ROOT);
  if (process.env.APNEYY_PRUNE_PHOTOS === '1' && source === 'firestore') console.log(`[photos] pruned ${prunePhotos(photoKeys, ROOT)} unused files`);

  // Two listings can't share a URL.
  const seen = new Set();
  for (const b of businesses) {
    if (seen.has(b.slug)) b.slug = `${b.slug}-${b.id.slice(0, 5).toLowerCase()}`;
    seen.add(b.slug);
  }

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
  // Only read by the next build, as its fallback when Firestore can't be read.
  if (!sample) write('snapshot.json', { generatedAt, sample, businesses, catalog, features });
  write('features.json', { web: features });
  write('events.json', { generatedAt, events });
  write('directory.json', { generatedAt, sample, entries: compactAll(entries) });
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

  for (const b of businesses) {
    write(`b/${b.slug}.json`, { business: b, similar: compactAll(similarTo(b, entries)), sample });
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
  for (const c of cities) {
    write(`city/${c.key.replace('/', '-')}.json`, {
      city: c.city,
      state: c.state,
      key: c.key,
      categoryCounts: c.categories,
      entries: compactAll(entries.filter(e => e.cityKey === c.key)),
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

  // Prerender routes. Static pages are discovered from the router.
  const routes = [
    ...businesses.map(b => `/business/${b.slug}`),
    ...Object.keys(categoryCounts).map(id => `/category/${id}`),
    ...cities.map(c => `/city/${c.key}`),
    ...cityCategoryPages,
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
