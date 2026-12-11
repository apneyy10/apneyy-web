import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import {
  BusinessData,
  CategoryData,
  CitySummary,
  CityData,
  DirectoryData,
  DirectoryEntry,
  HomeData,
} from '../models/directory.model';
import { slugify } from '../util/text.util';

const LIST_KEYS = ['extraCategories', 'tags', 'languages', 'dietary', 'cuisines', 'services', 'connections'] as const;
const TEXT_KEYS = ['nameNative', 'postalCode', 'priceRange', 'photo', 'logo', 'summary'] as const;

/**
 * The build leaves empty fields out of listing cards to keep the files small
 * (scripts/build-data.mjs compact()); put the defaults back so the app sees full entries.
 */
export function inflate(raw: Partial<DirectoryEntry>): DirectoryEntry {
  const e = { ...raw } as DirectoryEntry & Record<string, unknown>;
  for (const k of LIST_KEYS) if (!Array.isArray(e[k])) (e as any)[k] = [];
  for (const k of TEXT_KEYS) if (typeof e[k] !== 'string') (e as any)[k] = '';
  e.hours ??= null;
  e.timezone ||= 'America/New_York';
  e.lat ??= null;
  e.lng ??= null;
  e.createdAt ??= 0;
  e.cityKey ||= `${(e.state || '').toLowerCase()}/${slugify(e.city || '')}`;
  return e;
}

const inflateAll = (list: Partial<DirectoryEntry>[] | undefined) => (list ?? []).map(inflate);

/**
 * Reads the static directory published with the site (see scripts/build-data.mjs).
 * These files come from the CDN, so browsing costs no Firestore reads. Requests
 * made while prerendering are embedded in the page (HTTP transfer cache), so a
 * visitor's first view doesn't fetch them again.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<unknown>>();

  private get<T>(path: string, shape: (d: T) => T = d => d): Observable<T | null> {
    let req = this.cache.get(path) as Observable<T | null> | undefined;
    if (!req) {
      req = this.http.get<T>(`/data/${path}`).pipe(
        map(d => (d ? shape(d) : d)),
        catchError(() => of(null)),
        shareReplay({ bufferSize: 1, refCount: false })
      );
      this.cache.set(path, req);
    }
    return req;
  }

  home() {
    return this.get<HomeData>('home.json', d => ({ ...d, newest: inflateAll(d.newest) }));
  }

  /** Every listing in compact form. Large; only loaded in the browser for search. */
  directory() {
    return this.get<DirectoryData>('directory.json', d => ({ ...d, entries: inflateAll(d.entries) }));
  }

  cities() {
    return this.get<{ cities: CitySummary[] }>('cities.json');
  }

  business(slug: string) {
    return this.get<BusinessData>(`b/${encodeURIComponent(slug)}.json`, d => ({ ...d, similar: inflateAll(d.similar) }));
  }

  category(id: string) {
    return this.get<CategoryData>(`category/${encodeURIComponent(id)}.json`, d => ({ ...d, entries: inflateAll(d.entries) }));
  }

  city(state: string, city: string) {
    return this.get<CityData>(`city/${encodeURIComponent(state.toLowerCase())}-${encodeURIComponent(city)}.json`, d => ({
      ...d,
      entries: inflateAll(d.entries),
    }));
  }
}
