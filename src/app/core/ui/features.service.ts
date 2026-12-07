import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { Features, FEATURE_DEFAULTS, mergeFeatures } from '../config/features';
import { firebase } from '../firebase/firebase';

/**
 * Which optional sections are shown. Starts from the build snapshot so prerendered
 * pages match, then the browser checks the live switches once (1 read) so an admin's
 * change shows without waiting for a rebuild.
 */
@Injectable({ providedIn: 'root' })
export class FeaturesService {
  private readonly http = inject(HttpClient);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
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
      const { db, fs } = await firebase();
      const snap = await fs.getDoc(fs.doc(db, 'categories', 'siteFeatures'));
      if (snap.exists()) this.flags.set(mergeFeatures(snap.data()?.['web']));
    } catch {
      // Offline or blocked: keep the build snapshot.
    }
  }
}
