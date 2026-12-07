import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface GeoPoint {
  lat: number;
  lng: number;
}

const KEY = 'apneyy_geo';

/**
 * The shopper's current location, asked for only when they tap "Use my current location"
 * or sort by nearest. Kept for this browser tab so we don't ask again on every page.
 */
@Injectable({ providedIn: 'root' })
export class LocationService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly origin = signal<GeoPoint | null>(this.read());
  readonly locating = signal(false);

  get supported(): boolean {
    return this.browser && 'geolocation' in navigator;
  }

  /** Resolves with the location, or null if the shopper said no or it timed out. */
  locate(): Promise<GeoPoint | null> {
    const known = this.origin();
    if (known) return Promise.resolve(known);
    if (!this.supported) return Promise.resolve(null);
    this.locating.set(true);
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        pos => {
          const p = { lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4) };
          this.origin.set(p);
          try {
            sessionStorage.setItem(KEY, JSON.stringify(p));
          } catch {
            /* private mode */
          }
          this.locating.set(false);
          resolve(p);
        },
        () => {
          this.locating.set(false);
          resolve(null);
        },
        { maximumAge: 600000, timeout: 10000 }
      );
    });
  }

  private read(): GeoPoint | null {
    if (!this.browser) return null;
    try {
      const p = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      return p && typeof p.lat === 'number' && typeof p.lng === 'number' ? p : null;
    } catch {
      return null;
    }
  }
}
