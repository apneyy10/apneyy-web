import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { concat, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { DataService } from '../../core/data/data.service';
import { SearchService } from '../../core/data/search.service';
import { MovedEntry, withMoved } from '../../core/util/entry.util';
import { takeTurns } from '../../core/util/turns.util';
import { askedPage, hydrated } from '../../core/util/hydrated';
import { plural } from '../../core/util/text.util';
import { PAGE_SIZE, pageCount, pageOf } from '../../core/util/pages.util';
import { CategoryService } from '../../core/data/category.service';
import { SeoService } from '../../core/seo/seo.service';
import { CityData } from '../../core/models/directory.model';
import { stateName } from '../../core/constants/geography.constant';
import { categoryPlural, cityCategoryIndexable, inSentence } from '../../core/seo/category-names';
import { CityCategory, cityCategoryDescription, cityCategoryIntro, cityCategoryQuestions, cityCategoryTitle, cityDescription, languageCounts } from '../../core/seo/city-category';
import { askFormFor } from '../../core/util/quotes.util';
import { RevealDirective } from '../../core/ui/reveal.directive';
import { ListingViewService } from '../../core/ui/listing-view.service';
import { ViewToggleComponent } from '../../shared/view-toggle.component';
import { CardSkeletonComponent } from '../../shared/card-skeleton.component';
import { BusinessCardComponent } from '../../shared/business-card.component';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';
import { AskBoxComponent } from '../business/ask-box.component';

@Component({
  selector: 'app-city',
  standalone: true,
  imports: [RouterLink, RevealDirective, BusinessCardComponent, ViewToggleComponent, IconComponent, PagerComponent, CardSkeletonComponent, AskBoxComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="relative overflow-hidden bg-ink text-white">
      <div class="bg-motif absolute inset-0 opacity-20"></div>
      <div class="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand/50 blur-3xl"></div>
      <div class="apneyy-container relative py-8 sm:py-14">
        <nav class="text-xs text-white/60" aria-label="Breadcrumb">
          <a routerLink="/" class="hover:text-white">Home</a> / <a routerLink="/cities" class="hover:text-white">Cities</a> /
          @if (cat()) {
            <a [routerLink]="cityLink()" class="hover:text-white">{{ title() }}</a> / {{ catPlural() }}
          } @else {
            {{ title() }}
          }
        </nav>
        <h1 class="mt-3 animate-fade-up font-display text-4xl font-bold tracking-tight sm:text-5xl">{{ cat() ? catPlural() : 'Businesses' }} in {{ title() }}, {{ state() }}</h1>
        <p class="mt-3 min-h-6 max-w-2xl text-white/75">
          @if (data() !== undefined) { {{ intro() }} }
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
      <!-- A category page has a second column. It must not depend on the listings, or the page would jump when they load. -->
      <div [class]="cat() ? 'gap-x-8 gap-y-14 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem]' : ''">
        <div>
          @if (list().length) {
            <div class="mb-4 flex items-center justify-end gap-3">
              @if (languages().length) {
                <div class="-ml-4 flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 pl-4" role="group" aria-label="Languages spoken">
                  <button type="button" class="apneyy-chip shrink-0" [attr.aria-pressed]="!language()" (click)="speak('')">Any language</button>
                  @for (l of languages(); track l.name) {
                    <button type="button" class="apneyy-chip shrink-0" [attr.aria-pressed]="language() === l.name" (click)="speak(l.name)">{{ l.name }} spoken <span class="text-ink-4">{{ l.count }}</span></button>
                  }
                </div>
              }
              <app-view-toggle />
            </div>
          }
          <div id="listings" tabindex="-1" class="scroll-mt-24 focus:outline-none listings grid gap-5 sm:grid-cols-2 listgrid:grid-cols-1 listgrid:gap-0 listgrid:divide-y listgrid:divide-line" [class.lg:grid-cols-3]="!cat()" [attr.data-view]="views.choice()">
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

        @if (about(); as a) {
          @if (list().length) {
            <div class="mt-10 lg:mt-0">
              <app-ask-box class="lg:sticky lg:top-24" [form]="a.form" [what]="a.what" [listings]="shown()" />
            </div>
          }
          @if (a.questions.length) {
            <section class="mt-14 lg:mt-0" aria-labelledby="questions-h">
              <h2 id="questions-h" class="apneyy-h2">Questions and answers</h2>
              @for (item of a.questions; track item.q) {
                <h3 class="mt-6 font-semibold">{{ item.q }}</h3>
                <p class="mt-1.5 max-w-2xl leading-relaxed text-ink-2">{{ item.a }}</p>
              }
            </section>
          }
          <div class="mt-10 space-y-8 lg:col-start-2 lg:mt-0">
            @for (box of a.links; track box.title) {
              <nav [attr.aria-label]="box.title">
                <h2 class="font-display text-lg font-bold">{{ box.title }}</h2>
                <ul class="mt-2 divide-y divide-line text-sm">
                  @for (l of box.items; track l.link) {
                    <li><a [routerLink]="l.link" class="flex items-baseline justify-between gap-4 py-2.5 hover:text-brand"><span class="font-semibold">{{ l.name }}</span> <span class="shrink-0 text-ink-3">{{ l.note }}</span></a></li>
                  }
                </ul>
              </nav>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class CityComponent {
  readonly views = inject(ListingViewService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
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
  readonly state = computed(() => this.data()?.state ?? (this.params().get('state') ?? '').toUpperCase());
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
  /** Kept while the page is open, so its pages stay the same past the change of day. */
  private readonly today = new Date();
  readonly list = computed(() => {
    const all = this.data()?.entries ?? [];
    const built = (this.hydrated() ? takeTurns(all, this.data()?.ties, this.today) : all).filter(e => !this.cat() || e.category === this.cat() || (e.extraCategories ?? []).includes(this.cat()));
    return withMoved(built, this.hydrated() ? this.moved() : [], true);
  });
  readonly hydrated = hydrated(() => !!this.data());
  readonly skeletons = Array.from({ length: PAGE_SIZE }, (_, i) => i);
  private readonly asked = askedPage(this.hydrated);
  /** Languages to filter by: only those of the listings here, so most pages have none. */
  readonly languages = computed(() => languageCounts(this.list()));
  private readonly wanted = signal('');
  readonly language = computed(() => (this.languages().some(l => l.name === this.wanted()) ? this.wanted() : ''));
  readonly shown = computed(() => (this.language() ? this.list().filter(e => e.languages.includes(this.language())) : this.list()));
  readonly pages = computed(() => pageCount(this.shown().length));
  readonly page = computed(() => Math.min(this.asked(), this.pages()));
  readonly rows = computed(() => pageOf(this.shown(), this.page()));

  private readonly words = computed<CityCategory>(() => ({ city: this.title(), state: this.state(), category: this.cat(), plural: this.catPlural(), list: this.list() }));
  readonly intro = computed(() =>
    this.cat() ? cityCategoryIntro(this.words()) : `${plural(this.list().length, 'place')} in ${this.title()}, ${stateName(this.state())}: shopping, services, food and community.`
  );
  /** Around the listings of a category: who to ask, questions, and pages like this one. */
  readonly about = computed(() => {
    const d = this.data();
    const cat = this.cat();
    if (!d || !cat) return null;
    const near = (d.near?.[cat] ?? []).map(c => ({ link: `/city/${c.key}/${cat}`, name: `${c.city}, ${c.state}`, note: `${plural(c.count, 'place')}, ${c.miles} mi` }));
    return {
      form: askFormFor(cat),
      what: `${inSentence(this.catPlural())} in ${d.city}`,
      questions: cityCategoryQuestions(this.words()),
      links: [
        { title: `More in ${d.city}`, items: this.related(cat) },
        { title: `${this.catPlural()} near ${d.city}`, items: near },
      ].filter(box => box.items.length),
    };
  });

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

  speak(language: string): void {
    this.wanted.set(language);
    if (this.asked() > 1) void this.router.navigate([], { replaceUrl: true });
  }

  /** Other categories with a page in this city: first the same kind of business, last the ones that fit nowhere else. */
  private related(cat: string): { link: string; name: string; note: string }[] {
    const kind = (id: string) => (id === 'other_service' ? 0 : this.catSvc.group(id) === this.catSvc.group(cat) ? 2 : 1);
    return this.cats()
      .filter(c => c.id !== cat && cityCategoryIndexable(c.count, this.cats().length))
      .sort((a, b) => kind(b.id) - kind(a.id))
      .slice(0, 6)
      .map(c => ({ link: `${this.cityLink()}/${c.id}`, name: `${categoryPlural(c.id, c.label)} in ${this.title()}`, note: plural(c.count, 'place') }));
  }

  private setSeo(d: CityData | null | undefined, cat: string): void {
    const base = this.cityLink();
    const path = cat ? `${base}/${cat}` : base;
    if (!d && this.seo.has(path)) return;
    const city = this.title();
    const state = this.state();
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Cities', path: '/cities' }, { name: `${city}, ${state}`, path: base }];
    if (cat) {
      const words = this.words();
      this.seo.set({
        title: cityCategoryTitle(words),
        description: cityCategoryDescription(words),
        path,
        noindex: !d?.categoryCounts?.[cat] || !cityCategoryIndexable(words.list.length, Object.keys(d.categoryCounts).length),
        jsonLd: [
          this.seo.breadcrumbs([...crumbs, { name: words.plural, path }]),
          ...(words.list.length ? [this.seo.listings(`${words.plural} in ${city}, ${state}`, words.list.slice(0, PAGE_SIZE))] : []),
        ],
      });
      return;
    }
    const other = this.cats().filter(c => c.id === 'other_service');
    const kinds = [...this.cats().filter(c => !other.includes(c)), ...other].map(c => inSentence(categoryPlural(c.id, c.label)));
    this.seo.set({
      title: `Businesses in ${city}, ${state}`,
      description: cityDescription(city, state, d?.entries ?? [], kinds),
      path,
      noindex: !d || !d.entries.length,
      jsonLd: this.seo.breadcrumbs(crumbs),
    });
  }
}
