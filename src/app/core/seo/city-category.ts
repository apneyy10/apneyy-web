import { countryOf, stateName } from '../constants/geography.constant';
import { DirectoryEntry } from '../models/directory.model';
import { andList, orList, otherLanguages, plural as counted } from '../util/text.util';
import { askFormFor } from '../util/quotes.util';
import { ADVICE, Question } from './category-advice';
import { inSentence } from './category-names';

/**
 * The words on a category page of a city ("Grocery stores in Edison, NJ"), for shoppers and search engines. There are
 * thousands of these pages, so everything here comes from the page's own listings and is left out when they don't have
 * it: no page may promise a language, a phone number or a rating that isn't on it.
 */
export interface CityCategory {
  city: string;
  state: string;
  category: string;
  /** From categoryPlural(). */
  plural: string;
  list: DirectoryEntry[];
}

/** The categories with "Get Quote". All others have "Send Enquiry", as on business pages. */
const givesQuotes = (category: string): boolean => askFormFor(category) !== 'enquiry';

/** Languages other than English, with how many listings speak each, most common first. */
export function languageCounts(list: DirectoryEntry[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of list) for (const l of otherLanguages(e.languages)) counts.set(l, (counts.get(l) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The one or two languages the whole page can be described by: at least one listing in five speaks them. */
const typicalLanguages = (list: DirectoryEntry[]): string[] =>
  languageCounts(list).filter(l => l.count * 5 >= list.length).slice(0, 2).map(l => l.name);

/** What a shopper finds on the listings: "Compare addresses and phone numbers", or "See the address" of a single one. */
function details(list: DirectoryEntry[]): string {
  const several = list.length > 1;
  const found = [
    ...(list.some(e => e.street) ? [several ? 'addresses' : 'address'] : []),
    ...(list.some(e => e.phone) ? [several ? 'phone numbers' : 'phone number'] : []),
  ];
  return found.length ? `${several ? 'Compare' : 'See the'} ${andList(found)}` : '';
}

export function cityCategoryTitle({ city, state, plural, list }: CityCategory): string {
  const count = list.length >= 10 ? `${list.length.toLocaleString('en-US')} ` : '';
  const languages = typicalLanguages(list);
  return `${count}${plural} in ${city}, ${state}${languages.length ? ` | ${languages.join(' & ')} spoken` : ''}`;
}

/** With the names of the first listings, so that no two pages have the same one. */
export function cityCategoryDescription({ city, state, category, plural, list }: CityCategory): string {
  const languages = typicalLanguages(list);
  const found = details(list);
  return describe(`${list.length > 1 ? `${list.length.toLocaleString('en-US')} ${inSentence(plural)}` : plural} in ${city}, ${state}`, names(list), [
    ...(languages.length ? [`${andList(languages)} spoken`] : []),
    ...(found ? [found + (givesQuotes(category) ? ', or get a free quote' : '')] : []),
  ]);
}

/** For the page of a whole city: in a small place who is there, otherwise the kinds of business, most common first. */
export function cityDescription(city: string, state: string, list: DirectoryEntry[], kinds: string[]): string {
  return describe(`${counted(list.length, 'business', 'businesses')} in ${city}, ${state}`, list.length < 4 ? names(list) : kinds, [details(list)].filter(Boolean));
}

const names = (list: DirectoryEntry[]): string[] => list.map(e => e.name.replace(/\.+$/, ''));

/** Search engines show about this much of a description. */
const MAX_DESCRIPTION = 160;

/** As many of the first items as fit, up to three. */
function describe(start: string, items: string[], sentences: string[]): string {
  const end = ['', ...sentences].join('. ') + '.';
  for (let k = Math.min(3, items.length); k > 0; k--) {
    const some = items.slice(0, k);
    const text = `${start}: ${k < items.length ? `${some.join(', ')} and more` : andList(some)}${end}`;
    if (text.length <= MAX_DESCRIPTION) return text;
  }
  return start + end;
}

/** The line under the page's heading. */
export function cityCategoryIntro({ city, state, category, list }: CityCategory): string {
  const found = list.length > 1 ? details(list) : '';
  return [
    `${counted(list.length, 'place')} in ${city}, ${stateName(state)}.`,
    ...(found ? [`${found}, then call or ${givesQuotes(category) ? 'get a free quote' : 'visit'}.`] : []),
    'Apneyy is free to use and open to everyone.',
  ].join(' ');
}

export function cityCategoryQuestions({ city, state, category, plural, list }: CityCategory): Question[] {
  if (!list.length) return [];
  const what = inSentence(plural);
  const out: Question[] = [];
  if (list.length > 1) {
    out.push({
      q: `How many ${what} are there in ${city}?`,
      a: [`Apneyy lists ${list.length.toLocaleString('en-US')} ${what} in ${city}, ${stateName(state)}.`, contacts(list), zipCodes(state, list)].filter(Boolean).join(' '),
    });
  }
  const languages = languageCounts(list);
  if (languages.length) {
    const speakers = list.flatMap(e => {
      const spoken = otherLanguages(e.languages);
      return spoken.length ? [`${e.name} (${andList(spoken)})`] : [];
    });
    out.push({
      q: `Which ${what} in ${city} speak ${orList(languages.slice(0, 3).map(l => l.name))}?`,
      a: `${firstFew(speakers)}. We show a language only when the business has told us, so others may speak it too.`,
    });
  }
  const advice = ADVICE[category];
  if (advice) out.push({ q: advice.q.replace('{city}', city), a: advice.a });
  if (list.length > 1) {
    out.push({
      q: `Can I ask several ${what} at once?`,
      a: `Yes. Press ${givesQuotes(category) ? 'Get Quote' : 'Send Enquiry'} on this page, fill in one form and tick who gets it. Our team passes it on to each of them. It is free.`,
    });
  }
  return out;
}

/** "A, B, C, D, E and 4 more" */
function firstFew(items: string[]): string {
  return andList(items.length > 5 ? [...items.slice(0, 5), `${items.length - 5} more`] : items);
}

function contacts(list: DirectoryEntry[]): string {
  const phones = list.filter(e => e.phone).length;
  const streets = list.filter(e => e.street).length;
  if (phones === list.length && streets === list.length) return `${list.length === 2 ? 'Both' : 'All'} have a phone number and a street address.`;
  const some = [...(phones ? [`${phones} with a phone number`] : []), ...(streets ? [`${streets} with a street address`] : [])];
  return some.length ? `That includes ${andList(some)}.` : '';
}

/** Where in the city they are. Canadian postal codes cover a few houses each, so there it would say nothing. */
function zipCodes(state: string, list: DirectoryEntry[]): string {
  if (countryOf(state) !== 'US') return '';
  const counts = new Map<string, number>();
  for (const e of list) {
    const zip = /^\d{5}/.exec(e.postalCode)?.[0];
    if (zip) counts.set(zip, (counts.get(zip) ?? 0) + 1);
  }
  const zips = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!zips.length) return '';
  const shared = zips[0][1] > 1;
  return `${shared ? 'By ZIP code' : zips.length > 1 ? 'ZIP codes' : 'ZIP code'}: ${firstFew(zips.map(([zip, n]) => (shared ? `${zip} (${n})` : zip)))}.`;
}
