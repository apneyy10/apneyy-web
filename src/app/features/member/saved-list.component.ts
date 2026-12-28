import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SearchService } from '../../core/data/search.service';
import { SavedService } from '../../core/member/saved.service';
import { AuthService } from '../../core/auth/auth.service';
import { DirectoryEntry } from '../../core/models/directory.model';
import { askedPage, hydrated } from '../../core/util/hydrated';
import { pageCount, pageOf } from '../../core/util/pages.util';
import { ListingViewService } from '../../core/ui/listing-view.service';
import { ViewToggleComponent } from '../../shared/view-toggle.component';
import { BusinessCardComponent } from '../../shared/business-card.component';
import { CardSkeletonComponent } from '../../shared/card-skeleton.component';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';

/** Grid of saved businesses. */
@Component({
  selector: 'app-saved-list',
  standalone: true,
  imports: [RouterLink, BusinessCardComponent, ViewToggleComponent, CardSkeletonComponent, IconComponent, PagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <div class="rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center">
        <p class="text-ink-3">We couldn’t load your saved places. Check your connection and try again.</p>
        <button type="button" class="apneyy-btn-primary mt-6" (click)="load()">Try again</button>
      </div>
    } @else if (!ready()) {
      <div class="listings grid gap-5 sm:grid-cols-2 lg:grid-cols-3 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [attr.data-view]="views.choice()">@for (i of [1, 2, 3]; track i) { <app-card-skeleton /> }</div>
    } @else if (list().length) {
      <div class="mb-4 flex justify-end"><app-view-toggle /></div>
      <div id="saved-listings" tabindex="-1" class="scroll-mt-24 focus:outline-none listings grid gap-5 sm:grid-cols-2 lg:grid-cols-3 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [attr.data-view]="views.choice()">
        @for (e of rows(); track e.id) { <app-business-card [switchable]="true" class="animate-fade-up" [entry]="e" /> }
      </div>
      <app-pager [page]="page()" [pages]="pages()" for="saved-listings" [params]="{}" />
    } @else {
      <div class="animate-fade-up rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center">
        <span class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-light text-3xl text-brand"><app-icon name="heart" /></span>
        <h3 class="mt-3 font-display text-2xl font-bold">Nothing saved yet</h3>
        <p class="mx-auto mt-2 max-w-sm text-ink-3">Tap the heart on any business to keep it here, like a list of your go-to places.</p>
        <a routerLink="/search" class="apneyy-btn-primary mt-6">Start exploring</a>
      </div>
    }
  `,
})
export class SavedListComponent {
  readonly views = inject(ListingViewService);
  private readonly auth = inject(AuthService);
  private readonly saved = inject(SavedService);
  private readonly search = inject(SearchService);
  /** Cards by listing id; null once we know a listing is no longer live. */
  private readonly cards = signal(new Map<string, DirectoryEntry | null>());
  readonly failed = signal(false);
  readonly ready = computed(() => this.auth.ready() && this.saved.ids().every(id => this.cards().has(id)));
  readonly list = computed(() => this.saved.ids().map(id => this.cards().get(id)).filter((e): e is DirectoryEntry => !!e));
  private readonly hydrated = hydrated(() => this.ready());
  private readonly asked = askedPage(this.hydrated);
  readonly pages = computed(() => pageCount(this.list().length));
  readonly page = computed(() => Math.min(this.asked(), this.pages()));
  readonly rows = computed(() => pageOf(this.list(), this.page()));

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    effect(
      () => {
        this.saved.ids();
        untracked(() => void this.load());
      },
      { allowSignalWrites: true }
    );
  }

  async load(): Promise<void> {
    const ids = this.saved.ids().filter(id => !this.cards().has(id));
    if (!ids.length) return;
    this.failed.set(false);
    try {
      const found = new Map((await this.search.cards(ids)).map(e => [e.id, e]));
      this.cards.update(m => new Map([...m, ...ids.map(id => [id, found.get(id) ?? null] as const)]));
    } catch {
      this.failed.set(true);
    }
  }
}
