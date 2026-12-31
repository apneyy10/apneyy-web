import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ListingView = 'list' | 'tile';

const KEY = 'apneyy_view';

/** List or tiles for listings. Everyone starts with the list; a choice is remembered. */
@Injectable({ providedIn: 'root' })
export class ListingViewService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  /** What the shopper picked, or null for the usual view. */
  readonly choice = signal<ListingView | null>(this.read());
  readonly view = computed<ListingView>(() => this.choice() ?? 'list');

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
