#!/usr/bin/env node
/**
 * Builds the static directory that the public site reads.
 *
 * Runs before every build (npm "prebuild"). It reads every live
 * listing, the approved events and the settings from the Apneyy API, and writes
 * small JSON files under public/data/. Visitors browsing are then served
 * entirely by the CDN; only searching asks the API.
 *
 * Also writes public/sitemap.xml and prerender-routes.txt (one prerendered page
 * per business, category and city).
 *
 * Env:
 *   SITE_URL             Canonical origin, default https://apneyy.com
 *   APNEYY_API_URL       The API to read, default `apiUrl` in src/environments/environment.ts
 *   APNEYY_EXPORT_KEY    Lets this build read every listing from the API; nobody else can
 *   APNEYY_SAMPLE_DATA=1 Use the bundled sample businesses (preview deployments only)
 *   APNEYY_RAW_FILE      Read the listings from this JSON file instead (local testing without the key)
 *
 * If the API can't be read the build stops, so the current site stays up.
 * It never falls back to sample data on its own.
 *
 * No file here may hold the whole directory: everything under public/ can be downloaded by anyone.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { turnsOn } from './turns.mjs';
import { sampleBusinesses } from './sample-data.mjs';
import { optimizePhotos, ownPhotos, prunePhotos } from './listing-photos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data');

const API_URL = (process.env.APNEYY_API_URL || /apiUrl: '([^']*)'/.exec(readFileSync(join(ROOT, 'src/environments/environment.ts'), 'utf8'))?.[1] || '').replace(/\/+$/, '');
const SITE_URL = (process.env.SITE_URL || 'https://apneyy.com').replace(/\/+$/, '');
const USE_SAMPLE = process.env.APNEYY_SAMPLE_DATA === '1';

async function api(path) {
  if (!API_URL) throw new Error('apiUrl is not set in src/environments/environment.ts');
  const key = process.env.APNEYY_EXPORT_KEY;
  const res = await fetch(API_URL + path, { headers: key ? { 'x-export-key': key } : {}, signal: AbortSignal.timeout(30_000) });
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

/** City names the imported data has in another script or with a district. */
const CITY_FIXES = {
  'ロサンゼルス': 'Los Angeles',
  'ハーンドン': 'Herndon',
  'クリーブランド': 'Cleveland',
  'Towncenter, Jacksonville': 'Jacksonville',
};

/**
 * City names as typed by hand or copied from other sources ("san diego", "ASTORIA", "Matawan,", "Sterling VA 20164").
 * Same rule as tidyCity() in src/app/core/util/text.util.ts.
 */
export function tidyCity(s) {
  const cleaned = str(s).replace(/[\s,]+$/, '').replace(/,?\s+[A-Z]{2}\s+\d{5}(-\d{4})?$/, '');
  const city = CITY_FIXES[cleaned] || cleaned;
  const shouting = city.length > 3 && city === city.toUpperCase();
  return city
    .split(/\s+/)
    .map((w, i) => {
      if (i && /^(of|the|and|du|de|del|on|by)$/.test(w)) return w;
      return shouting || /^\p{Ll}/u.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
    })
    .join(' ');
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

/**
 * Names copied from other sources can carry characters nobody sees, or that show as empty boxes.
 * The joiners some scripts need (U+200C, U+200D) stay. Same rule as tidyName() in src/app/core/util/text.util.ts.
 */
export function tidyName(s) {
  return str(s).replace(/[\p{Cc}\p{Co}\u200b\u200e\u200f\u2028-\u202e\u2060\ufeff\ufffd]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** A filter shows once this many listings can match it. With fewer, nearly every search it is used in comes back empty. */
const MIN_FOR_FILTER = 10;

/** Which search filters enough listings can match. The site leaves the others out. */
export function usedFilters(entries) {
  const used = key => {
    const counts = new Map();
    for (const e of entries) for (const v of new Set(e[key])) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts].filter(([, n]) => n >= MIN_FOR_FILTER).map(([v]) => v).sort();
  };
  return { languages: used('languages'), dietary: used('dietary'), services: used('services'), hours: entries.filter(e => e.hours).length >= MIN_FOR_FILTER };
}

/** The public shape of a business. Never includes owner, compliance or audit fields. */
function toPublicBusiness(raw) {
  const a = raw.address || {};
  const city = tidyCity(a.city);
  const state = str(a.state).toUpperCase();
  const slug = slugify(raw.slug) || raw.id;
  const name = tidyName(raw.name);
  const nameNative = tidyName(raw.nameNative);
  return {
    id: raw.id,
    slug,
    name,
    // Some owners type the same name twice.
    nameNative: nameNative.toLowerCase() === name.toLowerCase() ? '' : nameNative,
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
    photos: ownPhotos(arr(raw.photos)).slice(0, 10),
    logo: str(raw.logo),
    licenseNumber: str(raw.licenseNumber),
    claimable: raw.claimable !== false,
    createdAt: toMillis(raw.createdAt),
    updatedAt: toMillis(raw.updatedAt),
    rating: raw.rating?.count > 0 ? { average: raw.rating.average, count: raw.rating.count } : null,
    cityKey: `${state.toLowerCase()}/${slugify(city)}`,
  };
}

/** The compact card shape used by lists and carousels. The API's search sends the same shape. */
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
    street: b.address.line1,
    phone: b.phone,
    rating: b.rating,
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
    // Only written when it's false.
    claimable: b.claimable ? null : false,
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

/** How many nearby cities a city's category page links to, and how far away they can be. */
const NEARBY = 6;
const NEARBY_MILES = 100;

/**
 * The closest cities that have a page for a category too, for "Grocery stores near Edison". A city is where the middle
 * one of its listings is, so that a wrong map pin doesn't move it. `pagesOf` says which categories a city has pages for.
 */
function nearbyCities(cities, byCity, pagesOf) {
  const middle = ns => ns.sort((a, b) => a - b)[ns.length >> 1];
  const spots = new Map();
  const withPage = new Map();
  for (const c of cities) {
    const pins = byCity.get(c.key).filter(e => e.lat != null && e.lng != null);
    if (!pins.length) continue;
    spots.set(c.key, { lat: middle(pins.map(e => e.lat)), lng: middle(pins.map(e => e.lng)) });
    for (const id of pagesOf(c)) {
      if (!withPage.has(id)) withPage.set(id, []);
      withPage.get(id).push(c);
    }
  }
  return (c, id) => {
    if (!spots.has(c.key)) return [];
    return (withPage.get(id) ?? [])
      .filter(o => o !== c)
      .map(o => ({ key: o.key, city: o.city, state: o.state, count: o.categories[id], miles: distanceKm(spots.get(c.key), spots.get(o.key)) / 1.609344 }))
      .filter(o => o.miles <= NEARBY_MILES)
      .sort((a, b) => a.miles - b.miles)
      .slice(0, NEARBY)
      .map(o => ({ ...o, miles: Math.max(1, Math.round(o.miles)) }));
  };
}

/** How much of phone and street a listing lacks: 0, 1 or 2. An address kept private isn't lacking. */
const gaps = b => (b.phone ? 0 : 1) + (b.address.line1 || b.hideAddress ? 0 : 1);

const compactAll = list => list.map(compact);

/** Category id -> group: the site's built-in list, with the admin-managed catalog over it. */
function categoryGroups(catalog) {
  const source = readFileSync(join(ROOT, 'src/app/core/constants/listing-options.constant.ts'), 'utf8');
  const groups = new Map([...source.matchAll(/\{ id: '(\w+)',[^\n]*? group: '(\w+)'/g)].map(m => [m[1], m[2]]));
  if (!groups.size) throw new Error('No categories found in listing-options.constant.ts');
  for (const item of catalog ?? []) if (item?.id && item.group) groups.set(item.id, item.group);
  return groups;
}

/**
 * The newest listings for the home page, taking one group of categories in turn and a different
 * category each time while there is one. Most listings are restaurants, so the plain newest would
 * nearly all be food. `entries` come in the site's own order, newest first.
 */
function newestMix(entries, groups, count = 12) {
  const byGroup = new Map(['beauty', 'shopping', 'food', 'services', 'community', 'events'].map(g => [g, new Map()]));
  for (const e of entries) {
    const cats = byGroup.get(groups.get(e.category) ?? 'services') ?? byGroup.get('services');
    if (!cats.has(e.category)) cats.set(e.category, []);
    if (cats.get(e.category).length < count) cats.get(e.category).push(e);
  }
  // Within a group: the newest of each category, then the second newest of each, and so on. "Other business" only fills gaps.
  const queues = [...byGroup.values()].map(cats => {
    const lists = [...cats].sort(([a], [b]) => (a === 'other_service') - (b === 'other_service')).map(([, list]) => list);
    return Array.from({ length: count }, (_, i) => lists.flatMap(l => l[i] ?? [])).flat();
  });
  return Array.from({ length: count }, (_, i) => queues.flatMap(q => q[i] ?? [])).flat().slice(0, count);
}

/** Listings per category data file. Big categories are split so a page never downloads thousands at once. */
const CATEGORY_CHUNK = 120;
/**
 * How far a category's pages go. Without an end, about a hundred files would hold every restaurant with its phone
 * number. City pages and search have the rest.
 */
const CATEGORY_MAX_CHUNKS = 5;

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

  if (USE_SAMPLE) {
    raw = sampleBusinesses();
    source = 'sample';
  } else if (process.env.APNEYY_RAW_FILE) {
    // Local testing only: listings as the API sends them. Events and settings are public, so they still come from the API.
    raw = JSON.parse(readFileSync(process.env.APNEYY_RAW_FILE, 'utf8'));
    [{ catalog, features }, events] = await Promise.all([fetchSettings(), fetchEvents()]);
    source = 'file';
  } else {
    try {
      [raw, { catalog, features }, events] = await Promise.all([fetchVerifiedBusinesses(), fetchSettings(), fetchEvents()]);
    } catch (e) {
      // Failing keeps the current deployment live. Never ship sample data by accident:
      // that is what replaced all real listings when the database quota ran out.
      const hint = /HTTP 403/.test(e.message) ? ' APNEYY_EXPORT_KEY is missing or not the one the API has.' : '';
      console.error(`[data] Could not read businesses: ${e.message.replace(/\.+$/, '')}.${hint} Stopping the build so the current site stays up.`);
      process.exit(1);
    }
    if (!raw.length) {
      console.error('[data] The API returned no verified businesses. Stopping the build so the current site stays up. Use APNEYY_SAMPLE_DATA=1 for a preview with sample data.');
      process.exit(1);
    }
  }

  const businesses = raw.map(toPublicBusiness).filter(b => b.name && b.address.city && b.address.state);
  if (source === 'api') await geocodeMissing(businesses);
  const photoKeys = await optimizePhotos(businesses, ROOT);
  if (process.env.APNEYY_PRUNE_PHOTOS === '1' && source === 'api') console.log(`[photos] pruned ${prunePhotos(photoKeys, ROOT)} unused files`);

  // Two listings can't share a URL.
  const seen = new Set();
  for (const b of businesses) {
    if (seen.has(b.slug)) b.slug = `${b.slug}-${b.id.slice(0, 5).toLowerCase()}`;
    seen.add(b.slug);
  }

  // Best first, by the rank the API gives each listing (points for a complete listing, reviews and so on, plus what an
  // admin added). It's used here only: nothing this build writes may hold it. Without one, listings that lack a phone
  // or street come after the complete ones. Equal ones take turns: the site puts them in a new order every day, for
  // which it gets the lengths of the stretches of equal listings (`ties`), and starts from the order of the build's day.
  const ranks = new Map(raw.map(b => [b.id, num(b.rank) ?? 0]));
  const rank = b => ranks.get(b.id) ?? 0;
  const turn = turnsOn(new Date());
  const turns = new Map(businesses.map(b => [b.id, turn(b.id)]));
  businesses.sort((a, b) => rank(b) - rank(a) || gaps(a) - gaps(b) || turns.get(a.id) - turns.get(b.id) || a.name.localeCompare(b.name));
  const entries = businesses.map(toEntry);
  const level = new Map(businesses.map(b => [b.id, `${rank(b)}|${gaps(b)}`]));
  const tiesOf = list => {
    const ties = [];
    list.forEach((e, i) => (i && level.get(e.id) === level.get(list[i - 1].id) ? ties[ties.length - 1]++ : ties.push(1)));
    return ties;
  };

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
  write('features.json', {
    web: features,
    filters: usedFilters(entries),
  });
  write('events.json', { generatedAt, events });
  write('cities.json', { cities: cities.map(({ categories, ...c }) => c) });
  write('home.json', {
    generatedAt,
    sample,
    total: entries.length,
    newest: compactAll(newestMix([...businesses].sort((a, b) => gaps(a) - gaps(b) || b.createdAt - a.createdAt || a.name.localeCompare(b.name)).map(toEntry), categoryGroups(catalog))),
    cities: cities.slice(0, 12).map(({ categories, ...c }) => c),
    cityCount: cities.length,
    categoryCounts,
    languageCounts,
  });

  const around = neighbours(entries);
  for (const b of businesses) {
    write(`b/${b.slug}.json`, { business: b, similar: compactAll(similarTo(b, around(b))), sample });
  }
  for (const id of Object.keys(categoryCounts)) {
    const list = entries.filter(e => e.category === id || e.extraCategories.includes(id));
    const cityCounts = {};
    for (const e of list) cityCounts[e.cityKey] = (cityCounts[e.cityKey] || 0) + 1;
    // The page file holds only the first chunk; the rest load when a shopper goes to a page further down.
    const pages = Math.min(CATEGORY_MAX_CHUNKS, Math.max(1, Math.ceil(list.length / CATEGORY_CHUNK)));
    for (let n = 2; n <= pages; n++) {
      write(`category/${id}/${n}.json`, { entries: compactAll(list.slice((n - 1) * CATEGORY_CHUNK, n * CATEGORY_CHUNK)) });
    }
    write(`category/${id}.json`, {
      id,
      total: list.length,
      pages,
      ties: tiesOf(list.slice(0, pages * CATEGORY_CHUNK)),
      entries: compactAll(list.slice(0, CATEGORY_CHUNK)),
      cities: Object.entries(cityCounts)
        .map(([key, count]) => ({ ...cityMap.get(key), count, categories: undefined }))
        .sort((a, b) => b.count - a.count),
      sample,
    });
  }
  const byCity = new Map(cities.map(c => [c.key, []]));
  for (const e of entries) byCity.get(e.cityKey).push(e);

  // City + category pages ("Restaurants in Edison, NJ"). Same rule as
  // cityCategoryIndexable() in src/app/core/seo/category-names.ts.
  const pagesOf = c => {
    const ids = Object.keys(c.categories);
    return ids.length < 2 ? [] : ids.filter(id => c.categories[id] >= 2);
  };
  const cityCategoryPages = cities.flatMap(c => pagesOf(c).map(id => `/city/${c.key}/${id}`));

  const nearby = nearbyCities(cities, byCity, pagesOf);
  for (const c of cities) {
    write(`city/${c.key.replace('/', '-')}.json`, {
      city: c.city,
      state: c.state,
      key: c.key,
      categoryCounts: c.categories,
      near: Object.fromEntries(Object.keys(c.categories).map(id => [id, nearby(c, id)]).filter(([, list]) => list.length)),
      ties: tiesOf(byCity.get(c.key)),
      entries: compactAll(byCity.get(c.key)),
      sample,
    });
  }

  // A listing with neither phone nor street has too little for a page of its own in search engines: its page opens
  // in the app from b/<slug>.json, but isn't prerendered or in the sitemap (business.component.ts marks it noindex).
  const withPage = businesses.filter(b => gaps(b) < 2);

  // Prerender routes. Static pages are discovered from the router.
  const routes = [
    ...withPage.map(b => `/business/${b.slug}`),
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
    for (const b of withPage) sitemaps.businesses.push({ loc: `/business/${b.slug}`, lastmod: day(b.updatedAt), image: b.photos?.[0] });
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
