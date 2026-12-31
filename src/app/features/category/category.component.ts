import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Subscription, concat, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { DataService } from '../../core/data/data.service';
import { SearchService } from '../../core/data/search.service';
import { CategoryService } from '../../core/data/category.service';
import { SeoService } from '../../core/seo/seo.service';
import { CategoryData, DirectoryEntry } from '../../core/models/directory.model';
import { CardSkeletonComponent } from '../../shared/card-skeleton.component';
import { RevealDirective } from '../../core/ui/reveal.directive';
import { ListingViewService } from '../../core/ui/listing-view.service';
import { ViewToggleComponent } from '../../shared/view-toggle.component';
import { BusinessCardComponent } from '../../shared/business-card.component';
import { MovedEntry, withMoved } from '../../core/util/entry.util';
import { takeTurns } from '../../core/util/turns.util';
import { isOpenNow } from '../../core/util/hours.util';
import { askedPage, hydrated } from '../../core/util/hydrated';
import { PAGE_SIZE, pageCount, pageOf } from '../../core/util/pages.util';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';
import { PhotoComponent } from '../../shared/photo.component';
import { categoryPlural, inSentence } from '../../core/seo/category-names';
import { COVERAGE } from '../../core/seo/coverage';
import { FeaturesService } from '../../core/ui/features.service';
import { NotFoundComponent } from '../pages/not-found.component';

@Component({
  selector: 'app-category',
  standalone: true,
  imports: [RouterLink, RevealDirective, BusinessCardComponent, ViewToggleComponent, IconComponent, PhotoComponent, PagerComponent, CardSkeletonComponent, NotFoundComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (unknown()) {
      <app-not-found />
    } @else {
    <section class="relative overflow-hidden border-b border-line bg-gradient-to-br from-[#fff3e4] to-paper">
      <app-photo class="absolute inset-y-0 right-0 hidden w-1/2 md:block" [key]="image()" sizes="50vw" [eager]="true" />
      <div class="absolute inset-0 hidden bg-gradient-to-r from-[#fff3e4] via-[#fff3e4]/90 to-transparent md:block"></div>
      <div class="bg-motif absolute inset-0 opacity-30 md:hidden"></div>
      <div class="apneyy-container relative py-12">
        <nav class="text-xs text-ink-3" aria-label="Breadcrumb"><a routerLink="/" class="hover:text-brand">Home</a> / <a routerLink="/categories" class="hover:text-brand">Categories</a> / {{ label() }}</nav>
        <div class="mt-3 flex items-center gap-4">
          <span class="grid h-16 w-16 shrink-0 animate-scale-in place-items-center rounded-2xl bg-white text-3xl text-brand shadow-card"><app-icon [name]="icon()" /></span>
          <div>
            <h1 class="animate-fade-up font-display text-3xl font-bold tracking-tight sm:text-4xl">{{ plural() }} in {{ coverage }}</h1>
            <p class="mt-1 min-h-6 text-ink-2">
              @if (data() !== undefined) { {{ count().toLocaleString('en-US') }} {{ count() === 1 ? 'place' : 'places' }} on Apneyy }
            </p>
          </div>
        </div>
        @if (data()?.cities?.length) {
          <div class="mt-6 flex flex-wrap gap-2">
            @for (c of data()!.cities.slice(0, 12); track c.key) {
              <a class="apneyy-chip !py-1.5" [routerLink]="'/city/' + c.key + '/' + id()">{{ c.city }}, {{ c.state }} <span class="text-ink-4">{{ c.count }}</span></a>
            }
          </div>
        }
      </div>
    </section>

    <div class="apneyy-container py-8">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        @if (hasHours()) {
        <button type="button" class="apneyy-chip" [attr.aria-pressed]="openNow()" (click)="toggleOpenNow()">
          <span class="h-2 w-2 rounded-full" [class]="openNow() ? 'bg-green-600' : 'bg-ink-4'"></span> Open now
        </button>
        }
        <div class="ml-auto flex items-center gap-1">
          <a routerLink="/search" [queryParams]="{ cat: id() }" class="apneyy-btn-ghost text-brand">More filters →</a>
          <app-view-toggle />
        </div>
      </div>
      @if (rows().length || (hydrated() && !ready())) {
        @if (failed() && !ready()) {
          <div class="rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center">
            <p class="text-ink-3">We couldn’t load this page. Check your connection and try again.</p>
            <button type="button" class="apneyy-btn-primary mt-6" (click)="failed.set(false)">Try again</button>
          </div>
        } @else {
          <div id="listings" tabindex="-1" class="scroll-mt-24 focus:outline-none listings grid gap-5 sm:grid-cols-2 lg:grid-cols-3 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [attr.data-view]="views.choice()">
            @for (e of rows(); track e.id; let i = $index) {
              <app-business-card [switchable]="true" [entry]="e" [appReveal]="i % 3" />
            } @empty {
              @for (i of skeletons; track i) { <app-card-skeleton /> }
            }
          </div>
        }
        <app-pager [page]="page()" [pages]="pages()" for="listings" [params]="{}" />
        @if (cutOff() && page() === pages()) {
          <div class="mt-10 text-center">
            <p class="text-ink-2">Looking for more {{ plural().toLowerCase() }}? Pick your city or search near you.</p>
            <div class="mt-4 flex flex-wrap justify-center gap-3">
              <a routerLink="/cities" class="apneyy-btn-outline">Browse cities</a>
              <a routerLink="/search" [queryParams]="{ cat: id() }" class="apneyy-btn-primary">Search {{ plural().toLowerCase() }}</a>
            </div>
          </div>
        }
      } @else if (data() !== undefined) {
        <div class="rounded-3xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-light text-3xl text-brand"><app-icon [name]="icon()" /></span>
          <h2 class="mt-3 font-display text-2xl font-bold">{{ openNow() ? 'Nothing open right now' : 'Coming soon' }}</h2>
          <p class="mx-auto mt-2 max-w-md text-ink-3">{{ openNow() ? 'Try again later, or turn off “Open now”.' : 'We’re adding ' + sentenceLabel() + ' every week. Know a great one? Tell them to list on Apneyy for free.' }}</p>
          <a routerLink="/categories" class="apneyy-btn-outline mt-6">Browse other categories</a>
        </div>
      }
    </div>
    }
  `,
})
export class CategoryComponent {
  readonly views = inject(ListingViewService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dataSvc = inject(DataService);
  private readonly search = inject(SearchService);
  private readonly cats = inject(CategoryService);
  private readonly seo = inject(SeoService);

  readonly id = toSignal(this.route.paramMap.pipe(map(p => p.get('id') ?? '')), { initialValue: '' });
  /** Undefined while it loads. A prerendered page keeps its list on screen until then. */
  readonly data = toSignal<CategoryData | null | undefined>(
    this.route.paramMap.pipe(
      map(p => p.get('id') ?? ''),
      tap(id => this.setSeo(id)),
      switchMap(id => concat(of(undefined), this.dataSvc.category(id).pipe(tap(d => this.setSeo(id, d)))))
    )
  );
  /** A mistyped or removed link: not a category we know, and nothing is listed in it. */
  readonly unknown = computed(() => !!this.id() && !this.data() && !this.cats.get(this.id()));
  readonly hasHours = inject(FeaturesService).hasHours;
  readonly openNow = signal(false);
  readonly skeletons = Array.from({ length: PAGE_SIZE }, (_, i) => i);
  readonly hydrated = hydrated(() => !!this.data());
  private readonly asked = askedPage(this.hydrated);
  /** The category this page was prerendered for. Its first rows are on screen already, so they stay until all is loaded. */
  private readonly prerendered = this.router.navigated ? null : this.route.snapshot.paramMap.get('id');
  /** Kept while the page is open, so its pages stay the same past the change of day. */
  private readonly today = new Date();

  /** Chunks loaded after the first (big categories are split; see build-data.mjs). */
  private readonly extra = signal<DirectoryEntry[]>([]);
  private readonly loaded = signal(1);
  readonly failed = signal(false);
  private fetching: Subscription | null = null;

  /** Listings the support team moved since the page was built. */
  private readonly moved = toSignal(
    this.route.paramMap.pipe(
      map(p => p.get('id') ?? ''),
      switchMap(cat => concat(of<MovedEntry[]>([]), this.search.moved({ cat })))
    ),
    { initialValue: [] as MovedEntry[] }
  );

  readonly coverage = COVERAGE;
  readonly label = computed(() => this.cats.label(this.id()));
  readonly sentenceLabel = computed(() => inSentence(this.label()));
  readonly plural = computed(() => categoryPlural(this.id(), this.label()));
  readonly icon = computed(() => this.cats.icon(this.id()));
  readonly image = computed(() => this.cats.image(this.id()));
  readonly count = computed(() => this.data()?.total ?? this.data()?.entries.length ?? 0);
  private readonly chunks = computed(() => this.data()?.pages ?? 1);
  /** What the chunks hold. Less than the category when it has more than CATEGORY_MAX_CHUNKS of them (build-data.mjs). */
  private readonly max = computed(() => (this.chunks() > 1 ? Math.min(this.count(), this.chunks() * this.data()!.entries.length) : this.count()));
  readonly cutOff = computed(() => this.max() < this.count());
  private readonly allLoaded = computed(() => this.loaded() >= this.chunks());
  /** The category in today's order once all of it is loaded; until then the start of it as it was built. */
  private readonly list = computed(() => {
    const built = [...(this.data()?.entries ?? []), ...this.extra()];
    const today = this.hydrated() && this.allLoaded() ? takeTurns(built, this.data()?.ties, this.today) : built;
    const l = withMoved(today, this.hydrated() ? this.moved() : [], built.length >= this.count());
    return this.cutOff() ? l.slice(0, this.max()) : l;
  });
  private readonly shown = computed(() => (this.openNow() ? this.list().filter(e => isOpenNow(e.hours, e.timezone) === true) : this.list()));
  readonly pages = computed(() => pageCount(this.allLoaded() || this.openNow() ? this.shown().length : this.max()));
  readonly page = computed(() => Math.min(this.asked(), this.pages()));
  /** Today's order needs every chunk. Only the first page of a prerendered category can show before that. */
  readonly ready = computed(() => this.data() !== undefined && (this.allLoaded() || (!this.openNow() && this.id() === this.prerendered && this.page() === 1)));
  readonly rows = computed(() => (this.ready() ? pageOf(this.shown(), this.page()) : []));

  constructor() {
    // A new category starts from its first chunk again.
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => {
      this.fetching?.unsubscribe();
      this.fetching = null;
      this.extra.set([]);
      this.loaded.set(1);
      this.failed.set(false);
    });
    effect(() => {
      if (!this.data() || !this.hydrated() || this.allLoaded() || this.failed()) return;
      untracked(() => this.load(2, this.chunks()));
    });
  }

  toggleOpenNow(): void {
    this.openNow.update(on => !on);
    if (this.asked() > 1) void this.router.navigate([], { replaceUrl: true });
  }

  private load(from: number, upTo: number): void {
    // A cached answer comes at once, before `fetching` is set.
    if (this.fetching && !this.fetching.closed) return;
    this.fetching = forkJoin(Array.from({ length: upTo - from + 1 }, (_, i) => this.dataSvc.categoryChunk(this.id(), from + i))).subscribe({
      next: added => {
        this.fetching = null;
        this.extra.update(l => [...l, ...added.flat()]);
        this.loaded.set(upTo);
      },
      error: () => {
        this.fetching = null;
        this.failed.set(true);
      },
    });
  }

  private setSeo(id: string, d?: CategoryData | null): void {
    // The not-found page sets its own title.
    if (!d && !this.cats.get(id)) return;
    const label = this.cats.label(id);
    const plural = categoryPlural(id, label);
    const n = d?.total ?? d?.entries.length ?? 0;
    const top = (d?.cities ?? []).slice(0, 3).map(c => c.city).join(', ');
    this.seo.set({
      title: `${plural} near you`,
      description: `Find ${n ? n.toLocaleString('en-US') + ' ' : ''}${inSentence(plural)} across ${COVERAGE}${top ? ', including in ' + top : ''}. Addresses, phone numbers and directions on Apneyy.`,
      path: `/category/${id}`,
      noindex: !!d && n === 0,
      jsonLd: [
        this.seo.breadcrumbs([{ name: 'Home', path: '/' }, { name: 'Categories', path: '/categories' }, { name: label, path: `/category/${id}` }]),
        ...(d?.entries.length
          ? [this.seo.listings(plural, d.entries.slice(0, PAGE_SIZE))]
          : []),
      ],
    });
  }
}
