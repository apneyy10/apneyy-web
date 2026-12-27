import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { Features, FEATURE_DEFAULTS, mergeFeatures } from '../config/features';
import { ApiService } from '../api/api.service';

/** Filter choices that at least one listing matches, as of the last build. */
export interface UsedFilters {
  languages: string[];
  dietary: string[];
  services: string[];
  /** Enough listings have opening hours, so "Open now" can find something. */
  hours: boolean;
}

/**
 * Which optional sections are shown. Starts from the build snapshot so prerendered
 * pages match, then the browser checks the live switches once so an admin's
 * change shows without waiting for a rebuild.
 */
@Injectable({ providedIn: 'root' })
export class FeaturesService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly flags = signal<Features>({ ...FEATURE_DEFAULTS });

  /** Null until known (or on an older build): then every filter is offered. */
  private readonly filters = signal<UsedFilters | null>(null);
  readonly hasHours = computed(() => this.filters()?.hours ?? true);

  /** Whether any listing matches this filter choice. */
  used(kind: 'languages' | 'dietary' | 'services', value: string): boolean {
    return this.filters()?.[kind]?.includes(value) ?? true;
  }

  load(): Promise<void> {
    const snapshot = firstValueFrom(this.http.get<{ web?: unknown; filters?: UsedFilters }>('/data/features.json'))
      .then(r => {
        this.flags.set(mergeFeatures(r?.web));
        this.filters.set(r?.filters ?? null);
      })
      .catch(() => undefined);
    if (this.browser) {
      void snapshot.then(() => setTimeout(() => this.refresh(), 0));
    }
    return snapshot;
  }

  private async refresh(): Promise<void> {
    try {
      const { siteFeatures } = await this.api.get<{ siteFeatures: { web?: unknown } | null }>('/public/settings');
      if (siteFeatures) this.flags.set(mergeFeatures(siteFeatures.web));
    } catch {
      // Offline or blocked: keep the build snapshot.
    }
  }
}
