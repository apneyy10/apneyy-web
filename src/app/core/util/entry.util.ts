import { DirectoryEntry } from '../models/directory.model';
import { slugify, tidyCity } from './text.util';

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
    name: e.name ?? '',
    nameNative: e.nameNative ?? '',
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
  };
}

export const expandEntries = (list: Partial<DirectoryEntry>[] | null | undefined): DirectoryEntry[] => (list ?? []).map(expandEntry);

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
