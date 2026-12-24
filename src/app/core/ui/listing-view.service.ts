import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ListingView = 'list' | 'tile';

const KEY = 'apneyy_view';
/** Same width as the `aslist` variant in tailwind.config.js. */
const PHONE = '(max-width: 639.98px)';

/** List or tiles for listings. Phones start with the list and bigger screens with tiles; a choice is remembered. */
@Injectable({ providedIn: 'root' })
export class ListingViewService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** What the shopper picked, or null to follow the screen. */
  readonly choice = signal<ListingView | null>(this.read());
  private readonly phone = signal(false);
  readonly view = computed<ListingView>(() => this.choice() ?? (this.phone() ? 'list' : 'tile'));

  constructor() {
    if (!this.browser) return;
    const m = window.matchMedia(PHONE);
    this.phone.set(m.matches);
    m.addEventListener('change', e => this.phone.set(e.matches));
  }

  set(view: ListingView): void {
    this.choice.set(view);
    try {
      localStorage.setItem(KEY, view);
    } catch {
      /* private mode */
    }
  }

  private read(): ListingView | null {
    if (!this.browser) return null;
    try {
      const v = localStorage.getItem(KEY);
      return v === 'list' || v === 'tile' ? v : null;
    } catch {
      return null;
    }
  }
}
