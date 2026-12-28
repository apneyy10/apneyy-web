import { FeaturesService } from '../../core/ui/features.service';
import { ChangeDetectionStrategy, Component, OnDestroy, PLATFORM_ID, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataService } from '../../core/data/data.service';
import { CategoryService } from '../../core/data/category.service';
import { SeoService } from '../../core/seo/seo.service';
import { SEARCH_TOUR, TourService } from '../../core/ui/tour.service';
import { GeoPoint, LocationService } from '../../core/ui/location.service';
import { CitySummary } from '../../core/models/directory.model';
import { SearchPage, SearchService } from '../../core/data/search.service';
import { EMPTY_FILTERS, SearchFilters, SortKey, fromParams, toParams } from '../../core/util/search.util';
import { PAGE_SIZE, pageCount, pageOf, pageParam } from '../../core/util/pages.util';
import { distanceMiles } from '../../core/util/text.util';
import { DIETARY, PRICE_RANGES, SERVICES } from '../../core/constants/listing-options.constant';
import { LANGUAGES } from '../../core/constants/languages.constant';
import { ListingViewService } from '../../core/ui/listing-view.service';
import { ViewToggleComponent } from '../../shared/view-toggle.component';
import { BusinessCardComponent } from '../../shared/business-card.component';
import { CardSkeletonComponent } from '../../shared/card-skeleton.component';
import { ToastService } from '../../core/ui/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';
import { COVERAGE } from '../../core/seo/coverage';

const hasFilters = (f: SearchFilters) => !!(f.categories.length + f.languages.length + f.dietary.length + f.services.length + f.price.length || f.group || f.openNow);
/** The API stops here too. Nobody goes this far; filters get them there sooner. */
const MAX_PAGES = 200;

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, RouterLink, BusinessCardComponent, ViewToggleComponent, CardSkeletonComponent, IconComponent, PagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="border-b border-line bg-white/60">
      <div class="apneyy-container py-6">
        <nav class="text-xs text-ink-3" aria-label="Breadcrumb"><a routerLink="/" class="hover:text-brand">Home</a> <span aria-hidden="true">/</span> Explore</nav>
        <h1 class="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">{{ heading() }}</h1>
        <form class="mt-5 flex flex-col gap-2 sm:flex-row" (submit)="$event.preventDefault()" role="search">
          <label class="relative flex-1">
            <span class="sr-only">Search</span>
            <svg class="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.3-4.3M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" /></svg>
            <input class="apneyy-input !py-3 !pl-11" placeholder="Name, shop, service or dish" [ngModel]="f().q" (ngModelChange)="typed({ q: $event })" name="q" autocomplete="off" />
          </label>
          <label class="relative sm:w-64">
            <span class="sr-only">Where</span>
            <svg class="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-saffron-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" /></svg>
            <input class="apneyy-input !py-3 !pl-11 !pr-12" [placeholder]="f().sort === 'distance' && origin() ? 'Near your current location' : 'City, state or ZIP'" [ngModel]="f().where" (ngModelChange)="typed({ where: $event })" name="where" list="city-list" autocomplete="off" />
            <button type="button" (click)="useMyLocation()" [disabled]="geo.locating()" title="Use my current location" aria-label="Use my current location"
              class="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-lg text-brand transition hover:bg-brand-light disabled:opacity-50"
              [class.bg-brand-light]="f().sort === 'distance' && !!origin()" [class.animate-pulse]="geo.locating()">
              <app-icon name="navigation" />
            </button>
            <datalist id="city-list">
              @for (c of cityOptions(); track c) { <option [value]="c"></option> }
            </datalist>
          </label>
        </form>
      </div>
    </div>

    <div class="apneyy-container grid gap-8 py-8 lg:grid-cols-[17rem_1fr]">
      <!-- Filters -->
      <aside class="hidden lg:block" data-tour="filters" aria-label="Filters">
        <div class="sticky top-24 max-h-[calc(100vh-7rem)] space-y-6 overflow-y-auto pb-6 pr-2">
          <ng-container *ngTemplateOutlet="filtersTpl" />
        </div>
      </aside>

      <div>
        <!-- Toolbar -->
        <div class="flex flex-wrap items-center gap-2">
          <p class="mr-auto text-sm text-ink-2" aria-live="polite">
            @if (loading()) { Loading businesses… } @else if (!failed()) { <strong class="text-ink">{{ total().toLocaleString() }}</strong> {{ nearby() ? 'nearby' : total() === 1 ? 'result' : 'results' }} }
          </p>
          <button type="button" class="apneyy-chip lg:hidden" data-tour="filters" (click)="sheet.set(true)">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M4 6h16M7 12h10M10 18h4" /></svg>
            Filters @if (activeCount()) { <span class="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{{ activeCount() }}</span> }
          </button>
          @if (hasHours() || f().openNow) {
          <button type="button" data-tour="open-now" class="apneyy-chip" [attr.aria-pressed]="f().openNow" (click)="patch({ openNow: !f().openNow })">
            <span class="h-2 w-2 rounded-full" [class]="f().openNow ? 'bg-green-600 animate-pulse-dot' : 'bg-ink-4'"></span> Open now
          </button>
          }
          <label class="flex items-center gap-2 text-sm" data-tour="sort">
            <span class="text-ink-3">Sort</span>
            <select class="apneyy-select !w-auto !py-2" [ngModel]="f().sort" (ngModelChange)="setSort($event)" name="sort">
              <option value="relevance">Best match</option>
              <option value="newest">Newest</option>
              <option value="name">A to Z</option>
              <option value="distance">Nearest to me</option>
            </select>
          </label>
          <app-view-toggle />
        </div>

        @if (chips().length) {
          <div class="mt-4 flex flex-wrap gap-2">
            @for (c of chips(); track c.key) {
              <button type="button" (click)="c.remove()" class="inline-flex animate-scale-in items-center gap-1.5 rounded-full bg-brand-light px-3 py-1.5 text-sm font-medium text-brand-ink transition hover:bg-brand hover:text-white">
                {{ c.label }} <app-icon name="x" /><span class="sr-only">Remove filter</span>
              </button>
            }
            <button type="button" class="apneyy-btn-ghost !py-1.5 text-brand" (click)="clear()">Clear all</button>
          </div>
        }

        <!-- Results -->
        <div id="results" tabindex="-1" class="mt-6 scroll-mt-24 focus:outline-none" data-tour="results">
          @if (loading()) {
            <div class="listings grid gap-5 sm:grid-cols-2 xl:grid-cols-3 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [attr.data-view]="views.choice()">
              @for (i of skeletons; track i) { <app-card-skeleton /> }
            </div>
          } @else if (failed()) {
            <div class="animate-fade-up rounded-3xl border border-dashed border-line bg-white px-6 py-16 text-center">
              <h2 class="font-display text-2xl font-bold">Search isn’t answering right now</h2>
              <p class="mx-auto mt-2 max-w-md text-ink-3">Check your connection and try again in a moment. You can still browse by category or city.</p>
              <div class="mt-6 flex flex-wrap justify-center gap-2">
                <button type="button" class="apneyy-btn-primary" (click)="retry()">Try again</button>
                <a routerLink="/categories" class="apneyy-btn-outline">Browse categories</a>
              </div>
            </div>
          } @else if (!shown().length) {
            <div class="animate-fade-up rounded-3xl border border-dashed border-line bg-white px-6 py-16 text-center">
              <span class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-light text-3xl text-brand"><app-icon name="search" /></span>
              <h2 class="mt-4 font-display text-2xl font-bold">No matches yet</h2>
              <p class="mx-auto mt-2 max-w-md text-ink-3">Try fewer filters, a nearby city, or a broader word like “restaurant” or “grocery”. New businesses join Apneyy every week.</p>
              <div class="mt-6 flex flex-wrap justify-center gap-2">
                @if (activeCount() || f().q || f().where) { <button type="button" class="apneyy-btn-primary" (click)="clear()">Clear search</button> }
                <a routerLink="/categories" class="apneyy-btn-outline">Browse categories</a>
              </div>
            </div>
          } @else {
            @if (nearbyNote(); as note) {
              <div class="mb-4 rounded-2xl bg-sunk px-4 py-3 text-sm text-ink-3">
                <p class="font-semibold text-ink">{{ note.title }}</p>
                <p class="mt-0.5">{{ note.text }}</p>
              </div>
            } @else if (partial()) {
              <p class="mb-4 rounded-2xl bg-sunk px-4 py-3 text-sm text-ink-3">No listing matches every word you typed, so these match some of them.</p>
            }
            <div class="listings grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [attr.data-view]="views.choice()" [class.opacity-50]="busy()" [attr.aria-busy]="busy()">
              @for (h of shown(); track h.entry.id; let i = $index) {
                <app-business-card [switchable]="true" class="animate-fade-up" [style.animation-delay.ms]="i * 35" [entry]="h.entry" [miles]="h.miles" />
              }
            </div>
            <app-pager [page]="page()" [pages]="pages()" for="results" [params]="address()" />
            @if (page() === MAX_PAGES && total() > MAX_PAGES * PAGE_SIZE) {
              <p class="mt-4 text-center text-sm text-ink-3">These are the first {{ (MAX_PAGES * PAGE_SIZE).toLocaleString() }}. Add a city or a filter to see others.</p>
            }
          }
        </div>
      </div>
    </div>

    <!-- Mobile filter sheet -->
    @if (sheet()) {
      <div class="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
        <div class="absolute inset-0 animate-fade-in bg-ink/50" (click)="sheet.set(false)"></div>
        <div class="absolute inset-x-0 bottom-0 flex max-h-[88vh] animate-slide-up flex-col rounded-t-3xl bg-paper shadow-2xl">
          <div class="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 class="font-display text-xl font-bold">Filters</h2>
            <button type="button" class="apneyy-btn-ghost" (click)="sheet.set(false)" aria-label="Close"><app-icon name="x" class="text-lg" /></button>
          </div>
          <div class="flex-1 space-y-6 overflow-y-auto px-5 py-5"><ng-container *ngTemplateOutlet="filtersTpl" /></div>
          <div class="flex gap-2 border-t border-line p-4">
            <button type="button" class="apneyy-btn-outline flex-1" (click)="clear()">Clear</button>
            <button type="button" class="apneyy-btn-primary flex-[2]" (click)="sheet.set(false)">Show {{ total().toLocaleString() }} results</button>
          </div>
        </div>
      </div>
    }

    <ng-template #filtersTpl>
      <fieldset>
        <legend class="mb-2.5 text-sm font-bold text-ink">Category</legend>
        <div class="space-y-1">
          @for (g of cats.groups(); track g.id) {
            <details class="group" [open]="g.categories.some(isSelectedCat)">
              <summary class="flex cursor-pointer list-none items-center justify-between rounded-lg px-2 py-1.5 text-sm font-semibold text-ink-2 hover:bg-sunk">
                <span class="inline-flex items-center gap-2"><app-icon class="text-ink-3" [name]="g.icon" /> {{ g.label }}</span>
                <span class="text-xs text-ink-4 transition group-open:rotate-90" aria-hidden="true">▶</span>
              </summary>
              <div class="ml-2 mt-1 space-y-0.5 border-l border-line pl-3">
                @for (c of g.categories; track c.id) {
                  <label class="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-sunk" [class.opacity-50]="!catCounts()[c.id] && !f().categories.includes(c.id)">
                    <input type="checkbox" class="h-4 w-4 rounded accent-[#a3242f]" [checked]="f().categories.includes(c.id)" (change)="toggle('categories', c.id)" />
                    <span class="flex-1">{{ c.label }}</span>
                    <span class="text-xs text-ink-4">{{ catCounts()[c.id] || 0 }}</span>
                  </label>
                }
              </div>
            </details>
          }
        </div>
      </fieldset>

      @if (languages().length) {
      <fieldset>
        <legend class="mb-2.5 text-sm font-bold text-ink">Language spoken</legend>
        <div class="flex flex-wrap gap-1.5">
          @for (l of languages(); track l.code) {
            <button type="button" class="apneyy-chip !px-3 !py-1.5 !text-xs" [attr.aria-pressed]="f().languages.includes(l.name)" (click)="toggle('languages', l.name)">{{ l.name }}</button>
          }
        </div>
      </fieldset>
      }

      @if (dietary().length) {
      <fieldset>
        <legend class="mb-2.5 text-sm font-bold text-ink">Dietary</legend>
        <div class="flex flex-wrap gap-1.5">
          @for (d of dietary(); track d.id) {
            <button type="button" class="apneyy-chip !px-3 !py-1.5 !text-xs" [attr.aria-pressed]="f().dietary.includes(d.id)" (click)="toggle('dietary', d.id)"><app-icon [name]="d.icon || 'leaf'" /> {{ d.label }}</button>
          }
        </div>
      </fieldset>
      }

      @if (features().listingPrice) {
      <fieldset>
        <legend class="mb-2.5 text-sm font-bold text-ink">Price</legend>
        <div class="flex gap-1.5">
          @for (p of prices; track p.value) {
            <button type="button" class="apneyy-chip flex-1 justify-center !px-2 !py-1.5" [attr.aria-pressed]="f().price.includes(p.value)" (click)="toggle('price', p.value)" [title]="p.desc">{{ p.value }}</button>
          }
        </div>
      </fieldset>
      }

      @if (services().length) {
      <fieldset>
        <legend class="mb-2.5 text-sm font-bold text-ink">Services</legend>
        <div class="flex flex-wrap gap-1.5">
          @for (s of services(); track s.id) {
            <button type="button" class="apneyy-chip !px-3 !py-1.5 !text-xs" [attr.aria-pressed]="f().services.includes(s.id)" (click)="toggle('services', s.id)">{{ s.label }}</button>
          }
        </div>
      </fieldset>
      }
    </ng-template>
  `,
})
export class SearchComponent implements OnDestroy {
  readonly views = inject(ListingViewService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly data = inject(DataService);
  private readonly api = inject(SearchService);
  readonly cats = inject(CategoryService);
  private readonly seo = inject(SeoService);
  private readonly tour = inject(TourService);
  private readonly toast = inject(ToastService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly PAGE_SIZE = PAGE_SIZE;
  readonly MAX_PAGES = MAX_PAGES;
  readonly skeletons = Array.from({ length: PAGE_SIZE }, (_, i) => i);
  readonly prices = PRICE_RANGES;
  private readonly featuresSvc = inject(FeaturesService);
  readonly features = this.featuresSvc.flags;
  readonly hasHours = this.featuresSvc.hasHours;
  /** Only choices that some listing matches; every listing has English, so alone it filters nothing. */
  readonly languages = computed(() => {
    const some = LANGUAGES.filter(l => l.code !== 'other' && this.featuresSvc.used('languages', l.name));
    return some.length > 1 ? some : [];
  });
  readonly dietary = computed(() => DIETARY.filter(d => this.featuresSvc.used('dietary', d.id)));
  readonly services = computed(() => SERVICES.filter(s => !s.foodOnly || ['dine_in', 'takeout', 'catering', 'buffet'].includes(s.id)).filter(s => this.featuresSvc.used('services', s.id)));

  readonly f = signal<SearchFilters>(fromParams(this.route.snapshot.queryParams));
  readonly page = signal(pageParam(this.route.snapshot.queryParams['page']));
  /** The page of results on screen; null until the first answer. */
  private readonly result = signal<SearchPage | null>(null);
  /** Page 1 of the same search, which alone has the category counts and the closest listings. */
  private readonly first = signal<SearchPage | null>(null);
  private firstFor = '';
  readonly failed = signal(false);
  readonly loading = computed(() => this.result() === null && !this.failed());
  /** Another page or a changed search is on its way; the old results stay in view until it lands. */
  readonly busy = signal(false);
  private readonly attempt = signal(0);
  /** Counts searches, so an answer to an older one is ignored. */
  private run = 0;
  readonly geo = inject(LocationService);
  readonly origin = this.geo.origin;
  readonly sheet = signal(false);
  private typeTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingTyped: Partial<SearchFilters> = {};
  private urlTimer: ReturnType<typeof setTimeout> | null = null;

  readonly shown = computed(() => {
    const origin = this.origin();
    const p = this.result();
    return (p?.entries ?? []).map(entry => ({ entry, miles: p?.miles ? (p.miles[entry.id] ?? null) : origin ? distanceMiles(origin, entry) : null }));
  });
  readonly nearby = computed(() => this.first()?.nearby ?? null);
  /** The filters the results on screen are for. New ones apply when their answer lands. */
  private readonly shownFor = signal<SearchFilters>(EMPTY_FILTERS);
  /** Says plainly that these aren't what was asked for, and why they are shown. */
  readonly nearbyNote = computed(() => {
    const n = this.nearby();
    if (!n) return null;
    const f = this.shownFor();
    const where = f.where.trim();
    const what = f.q.trim() ? `“${f.q.trim()}”` : hasFilters(f) ? 'these filters' : '';
    const title = what ? `No listing in ${where} matches ${what} yet` : `No listings in ${where} yet`;
    if (!n.food) return { title, text: `These are the closest ones${n.here ? '' : ` to ${where}`}.` };
    const near = `${n.here ? 'in' : 'near'} ${where}`;
    return { title, text: `${n.matches ? `Here are the closest matches, then other places to eat ${near}.` : `Here are places to eat ${near}.`} We don’t have every menu yet, so call to ask about the dish.` };
  });
  readonly total = computed(() => this.first()?.total ?? 0);
  readonly pages = computed(() => Math.min(MAX_PAGES, pageCount(this.total())));
  readonly partial = computed(() => !!this.first()?.partial);
  /** Category counts with every filter applied except category itself. */
  readonly catCounts = computed(() => this.first()?.categories ?? {});
  /** The address of this search, which the page numbers link to. */
  readonly address = computed(() => toParams(this.f()));

  private readonly cities = signal<CitySummary[]>([]);
  readonly cityOptions = computed(() => this.cities().slice(0, 300).map(c => `${c.city}, ${c.state}`));

  readonly activeCount = computed(() => {
    const f = this.f();
    return f.categories.length + f.languages.length + f.dietary.length + f.services.length + f.price.length + (f.group ? 1 : 0);
  });

  readonly heading = computed(() => {
    const f = this.f();
    const what = f.categories.length === 1 ? this.cats.label(f.categories[0]) : f.group ? this.cats.groups().find(g => g.id === f.group)?.label : f.q ? `“${f.q}”` : 'All businesses';
    return f.where ? `${what} near ${f.where}` : f.q || f.categories.length || f.group ? `${what}` : 'Explore businesses';
  });

  readonly chips = computed(() => {
    const f = this.f();
    const out: { key: string; label: string; remove: () => void }[] = [];
    if (f.group) out.push({ key: 'g', label: this.cats.groups().find(g => g.id === f.group)?.label ?? f.group, remove: () => this.patch({ group: '' }) });
    for (const c of f.categories) out.push({ key: 'c' + c, label: this.cats.label(c), remove: () => this.toggle('categories', c) });
    for (const l of f.languages) out.push({ key: 'l' + l, label: `Speaks ${l}`, remove: () => this.toggle('languages', l) });
    for (const d of f.dietary) out.push({ key: 'd' + d, label: DIETARY.find(x => x.id === d)?.label ?? d, remove: () => this.toggle('dietary', d) });
    for (const s of f.services) out.push({ key: 's' + s, label: SERVICES.find(x => x.id === s)?.label ?? s, remove: () => this.toggle('services', s) });
    for (const p of f.price) out.push({ key: 'p' + p, label: p, remove: () => this.toggle('price', p) });
    return out;
  });

  readonly isSelectedCat = (c: { id: string }) => this.f().categories.includes(c.id);

  constructor() {
    this.seo.set({
      title: 'Explore businesses near you',
      description: `Search restaurants, grocers, salons, wedding vendors, temples and services across ${COVERAGE}. Filter by language, Jain, halal, pure veg, price and open now.`,
      path: '/search',
    });

    // Back/forward, page numbers and links into /search update the filters and the page.
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe(p => {
      const next = fromParams(p);
      if (JSON.stringify(next) !== JSON.stringify(untracked(this.f))) {
        this.f.set(next);
        if (next.sort === 'distance') this.locate();
      }
      this.page.set(pageParam(p['page']));
    });

    // Searching happens in the browser only; the prerendered page shows skeletons.
    if (this.browser) {
      this.data.cities().subscribe(c => this.cities.set(c?.cities ?? []));
      effect(
        onCleanup => {
          this.attempt();
          const f = this.f();
          const origin = this.origin();
          const page = Math.min(this.page(), MAX_PAGES);
          // Finding the shopper changes their position and then the order: one search for both.
          const timer = setTimeout(() => void this.search(f, origin, page), 30);
          onCleanup(() => clearTimeout(timer));
        },
        { allowSignalWrites: true }
      );
    }

    afterNextRender(() => {
      if (this.f().sort === 'distance') this.locate();
      setTimeout(() => this.tour.startOnce('search', SEARCH_TOUR, 0), 1600);
    });
  }

  ngOnDestroy(): void {
    if (this.typeTimer) clearTimeout(this.typeTimer);
    if (this.urlTimer) clearTimeout(this.urlTimer);
  }

  private async search(f: SearchFilters, origin: GeoPoint | null, page: number): Promise<void> {
    const run = ++this.run;
    this.busy.set(true);
    // Nearest first needs to know where they are; locate() sets that, or picks another order.
    if (f.sort === 'distance' && !origin) return;
    const key = JSON.stringify([f, origin]);
    const known = this.firstFor === key ? this.first() : null;
    try {
      const [first, asked] = await Promise.all([
        known ?? this.api.search(f, origin, 1, PAGE_SIZE),
        page > 1 && !known?.nearby ? this.api.search(f, origin, page, PAGE_SIZE) : null,
      ]);
      if (run !== this.run) return;
      this.first.set(first);
      this.firstFor = key;
      // An old link can ask for a page that isn't there any more.
      if (page > this.pages()) return this.page.set(this.pages());
      this.shownFor.set(f);
      // The closest listings come all at once.
      this.result.set(first.nearby ? { ...first, entries: pageOf(first.entries, page) } : (asked ?? first));
      this.failed.set(false);
    } catch {
      if (run !== this.run) return;
      this.result.set(null);
      this.failed.set(true);
    }
    this.busy.set(false);
  }

  retry(): void {
    this.failed.set(false);
    this.attempt.update(n => n + 1);
  }

  patch(p: Partial<SearchFilters>): void {
    this.f.update(f => ({ ...f, ...p }));
    this.page.set(1);
    this.syncUrl();
  }

  /** Typing waits for a short pause, so a word is one search and not one per letter. */
  typed(p: Partial<SearchFilters>): void {
    this.pendingTyped = { ...this.pendingTyped, ...p };
    if (this.typeTimer) clearTimeout(this.typeTimer);
    this.typeTimer = setTimeout(() => {
      this.typeTimer = null;
      const next = this.pendingTyped;
      this.pendingTyped = {};
      this.patch(next);
    }, 300);
  }

  toggle(key: 'categories' | 'languages' | 'dietary' | 'services' | 'price', value: string): void {
    const list = this.f()[key];
    this.patch({ [key]: list.includes(value) ? list.filter(v => v !== value) : [...list, value] } as Partial<SearchFilters>);
  }

  setSort(sort: SortKey): void {
    this.patch({ sort });
    if (sort === 'distance') this.locate();
  }

  clear(): void {
    if (this.typeTimer) clearTimeout(this.typeTimer);
    this.typeTimer = null;
    this.pendingTyped = {};
    this.f.set({ ...EMPTY_FILTERS });
    this.page.set(1);
    this.syncUrl();
  }

  /** Sort by distance from where the shopper is now, instead of a typed city. */
  useMyLocation(): void {
    void this.geo.locate().then(p => {
      if (p) this.patch({ where: '', sort: 'distance' });
      else this.toast.show('We couldn’t get your location. Check location permission, or type a city or ZIP.', 'error');
    });
  }

  private locate(): void {
    if (this.origin()) return;
    void this.geo.locate().then(p => {
      if (!p) {
        this.toast.show('We couldn’t get your location. Type a city or ZIP instead.', 'error');
        this.patch({ sort: 'relevance' });
      }
    });
  }

  /** Typing updates the URL after a short pause so it can be shared and survives refresh. */
  private syncUrl(): void {
    if (this.urlTimer) clearTimeout(this.urlTimer);
    this.urlTimer = setTimeout(() => {
      void this.router.navigate([], { queryParams: toParams(this.f()), replaceUrl: true });
    }, 300);
  }
}
