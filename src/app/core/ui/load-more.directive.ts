import { Directive, ElementRef, NgZone, OnDestroy, PLATFORM_ID, afterNextRender, inject, output } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Lazy loading for long lists. Put it on the "Show more" row under a list:
 * it fires (appLoadMore) when the row comes within ~2 screens of view, and
 * keeps firing while the row stays near the viewport (short pages, wide
 * screens), so the shopper never has to press the button. The button still
 * works on its own for keyboard users and when IntersectionObserver is missing.
 */
@Directive({ selector: '[appLoadMore]', standalone: true })
export class LoadMoreDirective implements OnDestroy {
  readonly appLoadMore = output<void>();
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private observer: IntersectionObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private near = false;

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    afterNextRender(() => {
      if (!browser || !('IntersectionObserver' in window)) return;
      this.observer = new IntersectionObserver(
        es => {
          this.near = es.some(e => e.isIntersecting);
          if (this.near) this.fire();
        },
        { rootMargin: '0px 0px 1200px 0px' }
      );
      this.observer.observe(this.el.nativeElement);
    });
  }

  /** Emit, then check again shortly: the row may still be in view after the new cards render. */
  private fire(): void {
    if (this.timer) return;
    // Set first: the last cards can remove this row during emit, and ngOnDestroy must find the timer to clear it.
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.near) this.fire();
    }, 250);
    this.zone.run(() => this.appLoadMore.emit());
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.timer) clearTimeout(this.timer);
  }
}
