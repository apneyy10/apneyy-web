import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { ApiError, ApiService } from '../api/api.service';
import { DirectoryEntry } from '../models/directory.model';
import { MovedEntry, expandEntries, expandEntry } from '../util/entry.util';
import { SearchFilters, toParams } from '../util/search.util';

/** Set when nothing in the typed place matched, so these are the closest listings instead. */
export interface Nearby {
  /** Some have the typed words. */
  matches: boolean;
  /** Some are places to eat that aren't known to serve the typed dish. */
  food: boolean;
  /** All are in the typed place itself. */
  here: boolean;
}

export interface SearchPage {
  entries: DirectoryEntry[];
  nearby?: Nearby;
  /** Miles from the typed place, by listing id. Only with `nearby`. */
  miles?: Record<string, number>;
  /** Listings that match in all, not just on this page. */
  total: number;
  /** True when no listing has every word, so these have only some of them. */
  partial: boolean;
  /** Listings per category with the other filters kept. Only on the first page. */
  categories?: Record<string, number>;
}

export interface NameSuggestion {
  name: string;
  slug: string;
  category: string;
  city: string;
  state: string;
}

const CARDS_PER_REQUEST = 100;
const RETRY_AFTER_MS = [400, 1200];

/** Searches the live listings through the API, so shoppers never download the whole directory. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly api = inject(ApiService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  async search(f: SearchFilters, origin: { lat: number; lng: number } | null, page: number, limit: number): Promise<SearchPage> {
    const r = await this.get<Omit<SearchPage, 'entries' | 'miles'> & { items: (Partial<DirectoryEntry> & { miles?: number })[] }>('/public/search', {
      ...toParams(f),
      // About 100 m is close enough to sort by, and says less about where the shopper is.
      ...(origin ? { lat: origin.lat.toFixed(3), lng: origin.lng.toFixed(3) } : {}),
      page,
      limit,
    });
    const { items, ...rest } = r;
    const miles = r.nearby && Object.fromEntries(items.flatMap(i => (i.id && i.miles != null ? [[i.id, i.miles]] : [])));
    return { ...rest, entries: expandEntries(items), ...(miles ? { miles } : {}) };
  }

  /** Businesses whose name has the typed words. */
  async suggest(q: string): Promise<NameSuggestion[]> {
    return (await this.get<{ items: NameSuggestion[] }>('/public/suggest', { q })).items;
  }

  /**
   * The listings the support team moved in a category and/or city, each with its place in the full list (0 is the top).
   * Those pages are built in advance; see withMoved() in entry.util.ts. Without an answer they keep their built order.
   */
  async moved(where: { cat?: string; state?: string; city?: string }): Promise<MovedEntry[]> {
    if (!this.browser) return [];
    try {
      const { items } = await this.get<{ items: (Partial<DirectoryEntry> & { position: number })[] }>('/public/positions', where);
      return items.map(i => ({ entry: expandEntry(i), position: i.position }));
    } catch {
      return [];
    }
  }

  /** Cards for known listings. Ones that are no longer live are missing from the answer. */
  async cards(ids: string[]): Promise<DirectoryEntry[]> {
    const parts: string[][] = [];
    for (let i = 0; i < ids.length; i += CARDS_PER_REQUEST) parts.push(ids.slice(i, i + CARDS_PER_REQUEST));
    const pages = await Promise.all(parts.map(p => this.get<{ items: Partial<DirectoryEntry>[] }>('/public/businesses/cards', { ids: p.join(',') })));
    return pages.flatMap(p => expandEntries(p.items));
  }

  /** A busy moment on the server passes quickly, so try again before giving up. */
  private async get<T>(path: string, params: Record<string, string | number>): Promise<T> {
    for (let i = 0; ; i++) {
      try {
        return await this.api.get<T>(path, params);
      } catch (e) {
        if (!(e instanceof ApiError) || e.status < 500 || i >= RETRY_AFTER_MS.length) throw e;
        await new Promise(r => setTimeout(r, RETRY_AFTER_MS[i] * (0.75 + Math.random() / 2)));
      }
    }
  }
}
