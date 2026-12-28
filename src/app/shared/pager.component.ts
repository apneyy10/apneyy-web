import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Params, Router, RouterLink, Scroll } from '@angular/router';
import { filter } from 'rxjs';
import { pageSlots } from '../core/util/pages.util';

/**
 * Page numbers under a list. With `params` (the address's other parameters) every number is a link to `?page=n`, so
 * Back, reload and sharing keep the page. Without it the numbers are buttons that emit `go`. Either way the top of
 * the list, the element with the id in `for`, comes into view. `more` says there are pages after the last one we know.
 * Same component on all three sites.
 */
@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (pages() > 1) {
      <nav class="mt-8 flex flex-col items-center gap-2" aria-label="Pages">
        <ul class="flex items-center gap-1 sm:gap-1.5">
          <li><ng-container *ngTemplateOutlet="step; context: { to: page() - 1, label: 'Previous', path: 'm15 18-6-6 6-6', before: true }" /></li>
          @for (s of slots(); track s.key) {
            <li [class]="s.on === 'phone' ? 'sm:hidden' : s.on === 'wide' ? 'hidden sm:block' : ''">
              @if (s.page; as n) {
                @if (params()) {
                  <a [routerLink]="[]" [queryParams]="address(n)" (click)="turn($event)" class="apneyy-page" [attr.aria-current]="n === page() ? 'page' : null" [attr.aria-label]="'Page ' + n">{{ n }}</a>
                } @else {
                  <button type="button" (click)="press(n)" class="apneyy-page" [attr.aria-current]="n === page() ? 'page' : null" [attr.aria-label]="'Page ' + n">{{ n }}</button>
                }
              } @else {
                <span class="grid h-10 min-w-9 place-items-center text-ink-3 sm:min-w-10" aria-hidden="true">…</span>
              }
            </li>
          }
          @if (more()) { <li><span class="grid h-10 min-w-9 place-items-center text-ink-3 sm:min-w-10" aria-hidden="true">…</span></li> }
          <li><ng-container *ngTemplateOutlet="step; context: { to: page() + 1, label: 'Next', path: 'm9 18 6-6-6-6', before: false }" /></li>
        </ul>
        <p class="text-sm text-ink-3">Page {{ page().toLocaleString('en-US') }} {{ more() ? '' : 'of ' + pages().toLocaleString('en-US') }}</p>
      </nav>
    }

    <ng-template #step let-to="to" let-label="label" let-path="path" let-before="before">
      @if (to < 1 || to > pages()) {
        <span class="apneyy-page opacity-40" aria-hidden="true"><ng-container *ngTemplateOutlet="face; context: { label, path, before }" /></span>
      } @else if (params()) {
        <a [routerLink]="[]" [queryParams]="address(to)" (click)="turn($event)" class="apneyy-page" [attr.rel]="before ? 'prev' : 'next'" [attr.aria-label]="label + ' page'"><ng-container *ngTemplateOutlet="face; context: { label, path, before }" /></a>
      } @else {
        <button type="button" (click)="press(to)" class="apneyy-page" [attr.aria-label]="label + ' page'"><ng-container *ngTemplateOutlet="face; context: { label, path, before }" /></button>
      }
    </ng-template>

    <ng-template #face let-label="label" let-path="path" let-before="before">
      <svg class="h-4 w-4" [class.sm:order-last]="!before" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" [attr.d]="path" /></svg>
      <span class="hidden sm:inline">{{ label }}</span>
    </ng-template>
  `,
})
export class PagerComponent {
  readonly page = input.required<number>();
  readonly pages = input.required<number>();
  readonly more = input(false);
  readonly for = input.required<string>();
  readonly params = input<Params | null>(null);
  readonly go = output<number>();

  readonly slots = computed(() => pageSlots(this.page(), this.pages()));
  private turning = false;

  constructor() {
    inject(Router)
      .events.pipe(filter(e => e instanceof Scroll), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.turning) return;
        this.turning = false;
        // The router is about to scroll to the very top, above the list.
        queueMicrotask(() => this.toList());
      });
  }

  address(n: number): Params {
    return { ...this.params(), page: n > 1 ? n : null };
  }

  /** A link was followed here, not opened in a new tab. */
  turn(e: MouseEvent): void {
    this.turning = !(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
  }

  press(n: number): void {
    this.go.emit(n);
    this.toList();
  }

  private toList(): void {
    const list = document.getElementById(this.for());
    list?.scrollIntoView({ behavior: 'instant', block: 'start' });
    // The next Tab goes to the first item, not to what follows the pager.
    list?.focus({ preventScroll: true });
  }
}
