/**
 * How a listing from the API becomes what the site shows. The build uses it for every listing, and the
 * server (server.ts) for a page it makes on demand, so both come out the same.
 */
import { ownPhotos } from './own-photos.mjs';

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

/** The public shape of a business. Never includes owner, compliance or audit fields. */
export function toPublicBusiness(raw) {
  const a = raw.address || {};
  const city = tidyCity(a.city);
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
    photos: ownPhotos(arr(raw.photos)).slice(0, 10),
    logo: str(raw.logo),
    licenseNumber: str(raw.licenseNumber),
    createdAt: toMillis(raw.createdAt),
    updatedAt: toMillis(raw.updatedAt),
    rating: raw.rating?.count > 0 ? { average: raw.rating.average, count: raw.rating.count } : null,
    cityKey: `${state.toLowerCase()}/${slugify(city)}`,
  };
}

/** The compact card shape used by lists and carousels. The API's search sends the same shape. */
export function toEntry(b) {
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
  };
}

/**
 * Lists repeat thousands of entries, so they're written without empty fields
 * (src/app/core/util/entry.util.ts puts the defaults back in the browser).
 */
export function compact(e) {
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    if (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length)) continue;
    if (k === 'timezone' && (!e.hours || v === 'America/New_York')) continue;
    if (k === 'cityKey') continue; // rebuilt from state + city
    out[k] = typeof v === 'number' && (k === 'lat' || k === 'lng') ? Math.round(v * 1e4) / 1e4 : v;
  }
  return out;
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
export function similarTo(b, entries) {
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
