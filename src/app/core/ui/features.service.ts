import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { Features, FEATURE_DEFAULTS, mergeFeatures } from '../config/features';
import { ApiService } from '../api/api.service';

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
  /** Whether the paid plan is switched on. Only the live settings can turn it on. */
  readonly paidPlan = signal(false);
  readonly flags = signal<Features>({ ...FEATURE_DEFAULTS });

  load(): Promise<void> {
    const snapshot = firstValueFrom(this.http.get<{ web?: unknown }>('/data/features.json'))
      .then(r => this.flags.set(mergeFeatures(r?.web)))
      .catch(() => undefined);
    if (this.browser) {
      void snapshot.then(() => setTimeout(() => this.refresh(), 0));
    }
    return snapshot;
  }

  private async refresh(): Promise<void> {
    try {
      const { siteFeatures, paidPlan } = await this.api.get<{ siteFeatures: { web?: unknown } | null; paidPlan?: boolean }>('/public/settings');
      this.paidPlan.set(paidPlan === true);
      if (siteFeatures) this.flags.set(mergeFeatures(siteFeatures.web));
    } catch {
      // Offline or blocked: keep the build snapshot.
    }
  }
}
