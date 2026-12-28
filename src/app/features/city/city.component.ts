import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { concat, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { DataService } from '../../core/data/data.service';
import { SearchService } from '../../core/data/search.service';
import { MovedEntry, withMoved } from '../../core/util/entry.util';
import { askedPage, hydrated } from '../../core/util/hydrated';
import { PAGE_SIZE, pageCount, pageOf } from '../../core/util/pages.util';
import { CategoryService } from '../../core/data/category.service';
import { SeoService } from '../../core/seo/seo.service';
import { CityData } from '../../core/models/directory.model';
import { stateName } from '../../core/constants/geography.constant';
import { categoryPlural, cityCategoryIndexable, inSentence } from '../../core/seo/category-names';
import { RevealDirective } from '../../core/ui/reveal.directive';
import { ListingViewService } from '../../core/ui/listing-view.service';
import { ViewToggleComponent } from '../../shared/view-toggle.component';
import { CardSkeletonComponent } from '../../shared/card-skeleton.component';
import { BusinessCardComponent } from '../../shared/business-card.component';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';

@Component({
  selector: 'app-city',
  standalone: true,
  imports: [RouterLink, RevealDirective, BusinessCardComponent, ViewToggleComponent, IconComponent, PagerComponent, CardSkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="relative overflow-hidden bg-ink text-white">
      <div class="bg-motif absolute inset-0 opacity-20"></div>
      <div class="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand/50 blur-3xl"></div>
      <div class="apneyy-container relative py-14">
        <nav class="text-xs text-white/60" aria-label="Breadcrumb">
          <a routerLink="/" class="hover:text-white">Home</a> / <a routerLink="/cities" class="hover:text-white">Cities</a> /
          @if (cat()) {
            <a [routerLink]="cityLink()" class="hover:text-white">{{ title() }}</a> / {{ catPlural() }}
          } @else {
            {{ title() }}
          }
        </nav>
        <h1 class="mt-3 animate-fade-up font-display text-4xl font-bold tracking-tight sm:text-5xl">{{ cat() ? catPlural() : 'Businesses' }} in {{ title() }}</h1>
        <p class="mt-3 min-h-6 text-white/75">
          @if (data() !== undefined) {
            {{ list().length }} {{ list().length === 1 ? 'place' : 'places' }} in {{ title() }}, {{ fullState() }}{{ cat() ? '' : ': shopping, services, food and community.' }}
          }
        </p>
      </div>
    </section>

    <div class="apneyy-container py-8">
      @if (cats().length > 1) {
        <div class="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1">
          <a class="apneyy-chip shrink-0" [routerLink]="cityLink()" [attr.aria-current]="cat() === '' ? 'page' : null" [attr.aria-pressed]="cat() === ''">All</a>
          @for (c of cats(); track c.id) {
            <a class="apneyy-chip shrink-0" [routerLink]="cityLink() + '/' + c.id" [attr.aria-current]="cat() === c.id ? 'page' : null" [attr.aria-pressed]="cat() === c.id"><app-icon [name]="c.icon" /> {{ c.label }} <span class="text-ink-4">{{ c.count }}</span></a>
          }
        </div>
      }
      @if (list().length) {
        <div class="mb-4 flex justify-end"><app-view-toggle /></div>
      }
      <div id="listings" tabindex="-1" class="scroll-mt-24 focus:outline-none listings grid gap-5 sm:grid-cols-2 lg:grid-cols-3 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [attr.data-view]="views.choice()">
        @for (e of rows(); track e.id; let i = $index) {
          <app-business-card [switchable]="true" [entry]="e" [appReveal]="i % 3" />
        } @empty {
          @if (data() !== undefined) {
            <p class="col-span-full rounded-3xl border border-dashed border-line bg-white p-12 text-center text-ink-3">No businesses listed here yet.</p>
          } @else if (hydrated()) {
            @for (i of skeletons; track i) { <app-card-skeleton /> }
          }
        }
      </div>
      <app-pager [page]="page()" [pages]="pages()" for="listings" [params]="{}" />
      <div class="mt-10 text-center">
        <a routerLink="/search" [queryParams]="searchParams()" class="apneyy-btn-outline">Search & filter in {{ title() }} →</a>
      </div>
    </div>
  `,
})
export class CityComponent {
  readonly views = inject(ListingViewService);
  private readonly route = inject(ActivatedRoute);
  private readonly dataSvc = inject(DataService);
  private readonly search = inject(SearchService);
  private readonly catSvc = inject(CategoryService);
  private readonly seo = inject(SeoService);

  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  readonly cat = computed(() => this.params().get('category') ?? '');
  /** Undefined while it loads. A prerendered page keeps its list on screen until then. */
  readonly data = toSignal<CityData | null | undefined>(
    this.route.paramMap.pipe(
      map(p => ({ state: p.get('state') ?? '', city: p.get('city') ?? '' })),
      distinctUntilChanged((a, b) => a.state === b.state && a.city === b.city),
      switchMap(p => concat(of(undefined), this.dataSvc.city(p.state, p.city)))
    )
  );
  readonly title = computed(() => this.data()?.city ?? this.prettyCity());
  readonly fullState = computed(() => stateName(this.data()?.state ?? this.params().get('state') ?? ''));
  readonly cats = computed(() =>
    Object.entries(this.data()?.categoryCounts ?? {})
      .map(([id, count]) => ({ id, count, label: this.catSvc.label(id), icon: this.catSvc.icon(id) }))
      .sort((a, b) => b.count - a.count)
  );
  readonly catPlural = computed(() => categoryPlural(this.cat(), this.catSvc.label(this.cat())));
  readonly cityLink = computed(() => `/city/${(this.params().get('state') ?? '').toLowerCase()}/${this.params().get('city') ?? ''}`);
  readonly searchParams = computed(() => {
    const where = this.title() + ', ' + (this.data()?.state ?? '');
    return this.cat() ? { where, cat: this.cat() } : { where };
  });
  /** Listings the support team moved since the page was built. */
  private readonly moved = toSignal(
    this.route.paramMap.pipe(
      switchMap(p => concat(of<MovedEntry[]>([]), this.search.moved({
        state: p.get('state') ?? '',
        city: (p.get('city') ?? '').replace(/-/g, ' '),
        cat: p.get('category') ?? '',
      })))
    ),
    { initialValue: [] as MovedEntry[] }
  );
  readonly list = computed(() => {
    const built = (this.data()?.entries ?? []).filter(e => !this.cat() || e.category === this.cat() || (e.extraCategories ?? []).includes(this.cat()));
    return withMoved(built, this.hydrated() ? this.moved() : [], true);
  });
  readonly hydrated = hydrated(() => !!this.data());
  readonly skeletons = Array.from({ length: PAGE_SIZE }, (_, i) => i);
  private readonly asked = askedPage(this.hydrated);
  readonly pages = computed(() => pageCount(this.list().length));
  readonly page = computed(() => Math.min(this.asked(), this.pages()));
  readonly rows = computed(() => pageOf(this.list(), this.page()));

  private prettyCity(): string {
    return (this.params().get('city') ?? '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  constructor() {
    effect(() => {
      const d = this.data();
      const cat = this.cat();
      untracked(() => this.setSeo(d, cat));
    });
  }

  private setSeo(d: CityData | null | undefined, cat: string): void {
    const city = d?.city ?? this.prettyCity();
    const state = d?.state ?? (this.params().get('state') ?? '').toUpperCase();
    const base = this.cityLink();
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Cities', path: '/cities' }, { name: `${city}, ${state}`, path: base }];
    if (cat) {
      const plural = this.catPlural();
      const n = this.list().length;
      const known = !!d && !!d.categoryCounts?.[cat];
      this.seo.set({
        title: `${plural} in ${city}, ${state}`,
        description: `${n} ${inSentence(plural)} in ${city}, ${stateName(state)}. Hours, phone numbers, directions and reviews.`,
        path: `${base}/${cat}`,
        noindex: !known || !cityCategoryIndexable(n, Object.keys(d.categoryCounts ?? {}).length),
        jsonLd: [
          this.seo.breadcrumbs([...crumbs, { name: plural, path: `${base}/${cat}` }]),
          ...(n
            ? [{
                '@context': 'https://schema.org',
                '@type': 'ItemList',
                name: `${plural} in ${city}, ${state}`,
                itemListElement: this.list().slice(0, PAGE_SIZE).map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: this.seo.pageUrl(`/business/${e.slug}`), name: e.name })),
              }]
            : []),
        ],
      });
      return;
    }
    const top = Object.entries(d?.categoryCounts ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => inSentence(this.catSvc.label(id)))
      .join(', ');
    this.seo.set({
      title: `Businesses in ${city}, ${state}`,
      description: `${d?.entries.length ?? 0} businesses in ${city}, ${stateName(state)}${top ? ': ' + top + ' and more' : ''}. Hours, directions and reviews on Apneyy.`,
      path: base,
      noindex: !d || !d.entries.length,
      jsonLd: this.seo.breadcrumbs(crumbs),
    });
  }
}
