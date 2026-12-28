import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { expandEntries } from '../util/entry.util';
import {
  BusinessData,
  CategoryData,
  CitySummary,
  CityData,
  DirectoryEntry,
  HomeData,
} from '../models/directory.model';

/**
 * Reads the static files published with the site (see scripts/build-data.mjs).
 * These files come from the CDN, so browsing costs no API requests; searching does (SearchService). Requests
 * made while prerendering are embedded in the page (HTTP transfer cache), so a
 * visitor's first view doesn't fetch them again.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<unknown>>();

  private get<T>(path: string, fix: (d: T) => T = d => d): Observable<T | null> {
    let req = this.cache.get(path) as Observable<T | null> | undefined;
    if (!req) {
      req = this.http.get<T>(`/data/${path}`).pipe(
        map(d => (d ? fix(d) : d)),
        catchError(() => of(null)),
        shareReplay({ bufferSize: 1, refCount: false })
      );
      this.cache.set(path, req);
    }
    return req;
  }

  home() {
    return this.get<HomeData>('home.json', d => ({ ...d, newest: expandEntries(d.newest) }));
  }

  cities() {
    return this.get<{ cities: CitySummary[] }>('cities.json');
  }

  business(slug: string) {
    return this.get<BusinessData>(`b/${encodeURIComponent(slug)}.json`, d => ({ ...d, similar: expandEntries(d.similar) }));
  }

  category(id: string) {
    return this.get<CategoryData>(`category/${encodeURIComponent(id)}.json`, d => ({ ...d, entries: expandEntries(d.entries) }));
  }

  /** One later chunk of a big category (n >= 2). Fails when it can't be read, and asking again then tries again. */
  categoryChunk(id: string, n: number): Observable<DirectoryEntry[]> {
    const path = `category/${encodeURIComponent(id)}/${n}.json`;
    let req = this.cache.get(path) as Observable<DirectoryEntry[]> | undefined;
    if (!req) {
      req = this.http.get<{ entries: Partial<DirectoryEntry>[] }>(`/data/${path}`).pipe(
        map(d => expandEntries(d.entries)),
        shareReplay({ bufferSize: 1, refCount: false })
      );
      this.cache.set(path, req);
    }
    return req;
  }

  city(state: string, city: string) {
    return this.get<CityData>(`city/${encodeURIComponent(state.toLowerCase())}-${encodeURIComponent(city)}.json`, d => ({ ...d, entries: expandEntries(d.entries) }));
  }
}
