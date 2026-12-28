export function slugify(s: string): string {
  return (s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** City names the imported data has in another script or with a district. */
const CITY_FIXES: Record<string, string> = {
  'ロサンゼルス': 'Los Angeles',
  'ハーンドン': 'Herndon',
  'クリーブランド': 'Cleveland',
  'Towncenter, Jacksonville': 'Jacksonville',
};

/**
 * City names as typed by hand or copied from other sources ("san diego", "ASTORIA", "Matawan,", "Sterling VA 20164").
 * Same rule as tidyCity() in scripts/build-data.mjs.
 */
export function tidyCity(s: string): string {
  const cleaned = (s || '').trim().replace(/[\s,]+$/, '').replace(/,?\s+[A-Z]{2}\s+\d{5}(-\d{4})?$/, '');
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

/**
 * Names copied from other sources can carry characters nobody sees, or that show as empty boxes.
 * The joiners some scripts need (U+200C, U+200D) stay. Same rule as tidyName() in scripts/build-data.mjs.
 */
export function tidyName(s: string): string {
  return (s || '').replace(/[\p{Cc}\p{Co}\u200b\u200e\u200f\u2028-\u202e\u2060\ufeff\ufffd]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** The name in its own script, or nothing when the owner typed the same name twice. */
export function ownScriptName(native: string, name: string): string {
  const own = tidyName(native);
  return own.toLowerCase() === tidyName(name).toLowerCase() ? '' : own;
}

/** Every listing speaks English, so languages are worth showing only when there is another one. */
export function spokenLanguages(languages: string[]): string[] {
  return languages.some(l => l !== 'English') ? languages : [];
}

/** The languages worth pointing out: every listing speaks English, and "Other" says nothing. */
export function otherLanguages(languages: string[]): string[] {
  return languages.filter(l => l !== 'English' && l !== 'Other');
}

/** "A, B and C" */
export const andList = (items: string[]): string => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(items);
/** "A, B or C" */
export const orList = (items: string[]): string => new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(items);

/** Lowercase, accent-free text for matching. Keeps Indic and other scripts intact. */
export function fold(s: string): string {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function distanceMiles(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}
