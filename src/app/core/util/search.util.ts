import { DirectoryEntry } from '../models/directory.model';
import { isOpenNow } from './hours.util';
import { distanceMiles, fold } from './text.util';
import { CA_PROVINCES, US_STATES, stateName } from '../constants/geography.constant';

export type SortKey = 'relevance' | 'newest' | 'name' | 'distance';

export interface SearchFilters {
  q: string;
  where: string; // "Edison, NJ", a state code or a ZIP
  categories: string[];
  group: string;
  languages: string[];
  dietary: string[];
  services: string[];
  price: string[];
  openNow: boolean;
  sort: SortKey;
}

export const EMPTY_FILTERS: SearchFilters = {
  q: '',
  where: '',
  categories: [],
  group: '',
  languages: [],
  dietary: [],
  services: [],
  price: [],
  openNow: false,
  sort: 'relevance',
};

export interface SearchHit {
  entry: DirectoryEntry;
  score: number;
  miles: number | null;
  /** True when no listing matched every word, so this one matched only some of them. */
  partial?: boolean;
}

export interface SearchContext {
  categoryLabel: (id: string) => string;
  categoryGroup: (id: string) => string;
  origin: { lat: number; lng: number } | null;
}

/** Precomputed lowercase text per entry so typing stays instant on thousands of listings. */
const haystacks = new WeakMap<DirectoryEntry, { name: string; all: string }>();

function hay(e: DirectoryEntry, ctx: SearchContext) {
  let h = haystacks.get(e);
  if (!h) {
    const name = fold(`${e.name} ${e.nameNative}`);
    const all = fold(
      [name, ctx.categoryLabel(e.category), e.city, e.state, stateName(e.state), e.postalCode, e.summary, ...e.tags, ...e.languages, ...e.cuisines.map(c => c.replace(/_/g, ' '))].join(' | ')
    );
    // Leading space, and punctuation turned into spaces, so " word" finds the start of any word.
    h = { name, all: ' ' + all.replace(/[^\p{L}\p{N}|]+/gu, ' ') };
    haystacks.set(e, h);
  }
  return h;
}

/** Folded state name -> code, e.g. "new jersey" -> "nj". */
const STATE_BY_NAME: Record<string, string> = Object.fromEntries(Object.entries({ ...US_STATES, ...CA_PROVINCES }).map(([code, name]) => [fold(name), code.toLowerCase()]));
const STATE_CODES = new Set(Object.keys({ ...US_STATES, ...CA_PROVINCES }).map(c => c.toLowerCase()));

/** Turns "Edison NJ", "Edison, New Jersey", "Texas" or "TX" into a city part and a state code. */
export function parseWhere(where: string): { city: string; state: string; zip: string } {
  const w = fold(where).replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
  if (!w) return { city: '', state: '', zip: '' };
  const zip = w.match(/\b(\d{3,5})\b/)?.[1] ?? '';
  if (zip) return { city: '', state: '', zip };
  if (STATE_BY_NAME[w]) return { city: '', state: STATE_BY_NAME[w], zip: '' };
  if (w.length === 2 && STATE_CODES.has(w)) return { city: '', state: w, zip: '' };
  const comma = w.split(',').map(s => s.trim());
  if (comma.length > 1) {
    const st = comma[comma.length - 1];
    const state = STATE_BY_NAME[st] ?? (STATE_CODES.has(st.slice(0, 2)) && st.length === 2 ? st : '');
    return { city: comma.slice(0, -1).join(' ').trim(), state, zip: '' };
  }
  // No comma: a trailing state code or state name, as in "Edison NJ" or "Jersey City New Jersey".
  const words = w.split(' ');
  for (const n of [3, 2, 1]) {
    if (words.length <= n) continue;
    const tail = words.slice(-n).join(' ');
    const code = STATE_BY_NAME[tail] ?? (n === 1 && STATE_CODES.has(tail) ? tail : '');
    if (code) return { city: words.slice(0, -n).join(' '), state: code, zip: '' };
  }
  return { city: w, state: '', zip: '' };
}

function matchesWhere(e: DirectoryEntry, where: string): boolean {
  const { city, state, zip } = parseWhere(where);
  if (zip) return e.postalCode.startsWith(zip);
  if (state && e.state.toLowerCase() !== state) return false;
  // "New York" is both a city and a state: match either.
  if (!city) return true;
  const c = fold(e.city);
  if (c.includes(city)) return true;
  return !state && STATE_BY_NAME[city] === e.state.toLowerCase();
}

/** Words that say nothing about what the shopper wants ("biryani near me", "salons in Edison"). */
const STOP_WORDS = new Set(['a', 'an', 'the', 'in', 'at', 'on', 'of', 'for', 'to', 'by', 'and', 'or', 'with', 'near', 'nearby', 'me', 'my', 'around', 'close', 'best', 'top', 'good', 'place', 'places', 'find']);

/** Spellings and words people use for the same thing. */
const SYNONYMS: Record<string, string[]> = {
  saloon: ['salon'],
  parlor: ['salon', 'parlour'],
  parlour: ['salon', 'parlor'],
  barber: ['barber', 'salon', 'hair'],
  doctor: ['doctor', 'physician', 'clinic', 'medical'],
  dentist: ['dentist', 'dental'],
  lawyer: ['lawyer', 'attorney', 'legal'],
  attorney: ['attorney', 'lawyer', 'legal'],
  mehndi: ['mehndi', 'henna', 'mehendi', 'mehandi'],
  mehendi: ['mehndi', 'henna', 'mehendi'],
  henna: ['henna', 'mehndi', 'mehendi'],
  biriyani: ['biryani'],
  briyani: ['biryani'],
  biryanii: ['biryani'],
  gurudwara: ['gurdwara', 'gurudwara'],
  mandir: ['mandir', 'temple'],
  masjid: ['masjid', 'mosque'],
  mithai: ['mithai', 'sweet'],
  sweets: ['sweet', 'mithai'],
  groceries: ['grocery', 'groceries', 'market', 'bazaar'],
  supermarket: ['grocery', 'market'],
  cafe: ['cafe', 'café', 'chai', 'coffee'],
  tiffin: ['tiffin', 'catering'],
  dhaba: ['dhaba', 'restaurant'],
  veg: ['veg'],
  vegetarian: ['vegetarian', 'veg'],
  jeweler: ['jewel'],
  jeweller: ['jewel'],
  jewelry: ['jewel'],
  jewellery: ['jewel'],
};

/**
 * The word itself, then its singular forms and known synonyms. The extra forms must
 * start a word ("henna" should not match "Chennai"), so they carry a leading space.
 */
export function termVariants(t: string): string[] {
  const extra = new Set<string>(SYNONYMS[t] ?? []);
  if (t.length > 4 && t.endsWith('ies')) extra.add(t.slice(0, -3) + 'y');
  if (t.length > 4 && t.endsWith('es')) extra.add(t.slice(0, -2));
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) extra.add(t.slice(0, -1));
  extra.delete(t);
  return [t, ...[...extra].map(x => ` ${fold(x)}`)];
}

/** Search words from what the shopper typed, without filler words. */
export function searchTerms(q: string): string[] {
  const all = fold(q).split(/[\s,]+/).map(t => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  const kept = all.filter(t => !STOP_WORDS.has(t));
  return kept;
}

export function runSearch(entries: DirectoryEntry[], f: SearchFilters, ctx: SearchContext): SearchHit[] {
  const terms = searchTerms(f.q).map(t => ({ t, variants: termVariants(t) }));
  const now = new Date();
  const out: SearchHit[] = [];
  // Listings that match only some of the words, kept in case nothing matches all of them.
  const partial: { hit: SearchHit; matched: number }[] = [];

  for (const e of entries) {
    if (f.categories.length && !f.categories.includes(e.category) && !(e.extraCategories ?? []).some(c => f.categories.includes(c))) continue;
    if (f.group && ctx.categoryGroup(e.category) !== f.group) continue;
    if (f.languages.length && !f.languages.some(l => e.languages.includes(l))) continue;
    if (f.dietary.length && !f.dietary.every(d => e.dietary.includes(d))) continue;
    if (f.services.length && !f.services.every(s => e.services.includes(s))) continue;
    if (f.price.length && !f.price.includes(e.priceRange)) continue;
    if (!matchesWhere(e, f.where)) continue;
    if (f.openNow && isOpenNow(e.hours, e.timezone, now) !== true) continue;

    let score = 0;
    let matched = 0;
    if (terms.length) {
      const h = hay(e, ctx);
      for (const { variants } of terms) {
        const v = variants.find(x => h.all.includes(x));
        if (!v) continue;
        matched++;
        const w = v.trim();
        if (h.name.startsWith(w)) score += 12;
        else if (h.name.includes(` ${w}`)) score += 8;
        else if (h.name.includes(w)) score += 5;
        else score += 2;
      }
      if (!matched) continue;
    }
    const miles = ctx.origin ? distanceMiles(ctx.origin, e) : null;
    if (miles != null) score += Math.max(0, 6 - miles / 5);
    if (e.photo) score += 0.5;
    if (matched < terms.length) {
      if (!out.length) partial.push({ hit: { entry: e, score, miles, partial: true }, matched });
      continue;
    }
    out.push({ entry: e, score, miles });
  }

  // Nothing matched every word: show the listings that matched the most words.
  if (!out.length && partial.length) {
    const best = Math.max(...partial.map(p => p.matched));
    for (const p of partial) if (p.matched === best) out.push(p.hit);
  }

  const byName = (a: SearchHit, b: SearchHit) => a.entry.name.localeCompare(b.entry.name);
  switch (f.sort) {
    case 'newest':
      out.sort((a, b) => b.entry.createdAt - a.entry.createdAt || byName(a, b));
      break;
    case 'name':
      out.sort(byName);
      break;
    case 'distance':
      out.sort((a, b) => (a.miles ?? 1e9) - (b.miles ?? 1e9) || byName(a, b));
      break;
    default:
      out.sort((a, b) => b.score - a.score || b.entry.createdAt - a.entry.createdAt);
  }
  return out;
}

/** How many entries carry each value of a list field, for filter counts. */
export function facetCounts(hits: SearchHit[], pick: (e: DirectoryEntry) => string | string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { entry } of hits) {
    const v = pick(entry);
    for (const k of Array.isArray(v) ? v : [v]) if (k) counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}
