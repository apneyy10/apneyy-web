import { DirectoryEntry } from '../models/directory.model';
import { ownScriptName, slugify, tidyCity, tidyName } from './text.util';

/**
 * Lists in public/data are written without empty fields to keep them small
 * (see compact() in scripts/build-data.mjs). This puts the defaults back.
 */
export function expandEntry(e: Partial<DirectoryEntry>): DirectoryEntry {
  const state = e.state ?? '';
  const city = tidyCity(e.city ?? '');
  return {
    id: e.id ?? '',
    slug: e.slug ?? '',
    name: tidyName(e.name ?? ''),
    nameNative: ownScriptName(e.nameNative ?? '', e.name ?? ''),
    category: e.category ?? 'other_service',
    extraCategories: e.extraCategories ?? [],
    city,
    state,
    postalCode: e.postalCode ?? '',
    cityKey: e.cityKey || `${state.toLowerCase()}/${slugify(city)}`,
    street: e.street ?? '',
    phone: e.phone ?? '',
    rating: e.rating ?? null,
    tags: e.tags ?? [],
    languages: e.languages ?? [],
    dietary: e.dietary ?? [],
    cuisines: e.cuisines ?? [],
    services: e.services ?? [],
    connections: e.connections ?? [],
    priceRange: e.priceRange ?? '',
    photo: e.photo ?? '',
    logo: e.logo ?? '',
    summary: e.summary ?? '',
    hours: e.hours ?? null,
    timezone: e.timezone || 'America/New_York',
    lat: e.lat ?? null,
    lng: e.lng ?? null,
    createdAt: e.createdAt ?? 0,
    // Only sent when it's false.
    claimable: e.claimable !== false,
  };
}

export const expandEntries = (list: Partial<DirectoryEntry>[] | null | undefined): DirectoryEntry[] => (list ?? []).map(expandEntry);

/** A listing the support team moved, and its place in the full list. */
export interface MovedEntry {
  entry: DirectoryEntry;
  position: number;
}

/**
 * Puts the moved listings in their places. `list` may be only the start of the full list; a listing that belongs
 * further down is then left out until more is loaded (`complete` says there is no more).
 */
export function withMoved(list: DirectoryEntry[], moved: MovedEntry[], complete: boolean): DirectoryEntry[] {
  if (!moved.length) return list;
  const ids = new Set(moved.map(m => m.entry.id));
  const out = list.filter(e => !ids.has(e.id));
  for (const m of [...moved].sort((a, b) => a.position - b.position)) {
    if (m.position <= out.length || complete) out.splice(Math.min(m.position, out.length), 0, m.entry);
  }
  return out;
}

/**
 * The first import (a spreadsheet) gave every listing generic pictures that aren't of the business. They
 * came from these two hosts; owners' own uploads never do. scripts/listing-photos.mjs has the same rule.
 */
const GENERIC_PHOTO = /^https:\/\/(apneyyimages\.s3\.|drive\.google\.com\/)/;

/** Only photos of the business itself. */
export const ownPhotos = (photos: string[]): string[] => photos.filter(p => !GENERIC_PHOTO.test(p));

const LOCAL = /^\/img\/l\/([0-9a-f]+)-960\.webp$/;

/** srcset for a listing photo the build saved as WebP (null for any other URL). */
export function photoSrcset(src: string): string | null {
  const m = LOCAL.exec(src);
  return m ? `/img/l/${m[1]}-480.webp 480w, /img/l/${m[1]}-960.webp 960w` : null;
}
