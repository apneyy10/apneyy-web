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

/**
 * Listing photos copied onto the site at build time live at /img/l/<hash>-960.webp with a
 * 480px twin (scripts/listing-photos.mjs). Returns a srcset for those, null for any other URL.
 */
export function listingSrcset(url: string | null | undefined): string | null {
  const m = /^(\/img\/l\/[a-f0-9]+)-960\.webp$/.exec(url || '');
  return m ? `${m[1]}-480.webp 480w, ${m[1]}-960.webp 960w` : null;
}
