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

const SORTS: readonly string[] = ['relevance', 'newest', 'name', 'distance'];
const csv = (v: unknown) => (typeof v === 'string' && v ? v.split(',').map(s => s.trim()).filter(Boolean) : []);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Filters from the /search address. */
export function fromParams(p: Record<string, unknown>): SearchFilters {
  return {
    q: text(p['q'], 120),
    where: text(p['where'], 80),
    categories: csv(p['cat']),
    group: text(p['group'], 40),
    languages: csv(p['lang']),
    dietary: csv(p['diet']),
    services: csv(p['svc']),
    price: csv(p['price']),
    openNow: p['open'] === '1',
    sort: SORTS.includes(p['sort'] as string) ? (p['sort'] as SortKey) : 'relevance',
  };
}

/** The same filters as parameters, for the /search address and for the API, which share their names. */
export function toParams(f: SearchFilters): Record<string, string> {
  const p: Record<string, string> = {};
  if (f.q) p['q'] = f.q;
  if (f.where) p['where'] = f.where;
  if (f.categories.length) p['cat'] = f.categories.join(',');
  if (f.group) p['group'] = f.group;
  if (f.languages.length) p['lang'] = f.languages.join(',');
  if (f.dietary.length) p['diet'] = f.dietary.join(',');
  if (f.services.length) p['svc'] = f.services.join(',');
  if (f.price.length) p['price'] = f.price.join(',');
  if (f.openNow) p['open'] = '1';
  if (f.sort !== 'relevance') p['sort'] = f.sort;
  return p;
}
