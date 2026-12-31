import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DirectoryEntry } from '../core/models/directory.model';
import { LeadsService } from '../core/data/leads.service';
import { CategoryService } from '../core/data/category.service';
import { isOpenNow, statusLine } from '../core/util/hours.util';
import { otherLanguages } from '../core/util/text.util';
import { claimUrl } from '../core/util/claim.util';
import { DIETARY, labelFor } from '../core/constants/listing-options.constant';
import { CoverComponent } from './cover.component';
import { SaveButtonComponent } from './save-button.component';
import { RatingComponent } from './rating.component';
import { IconComponent } from './icon.component';
import { ListingViewService } from '../core/ui/listing-view.service';
import { FeaturesService } from '../core/ui/features.service';

@Component({
  selector: 'app-business-card',
  standalone: true,
  imports: [RouterLink, CoverComponent, SaveButtonComponent, IconComponent, RatingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article class="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift aslist:flex-row aslist:gap-4 aslist:overflow-visible aslist:rounded-none aslist:border-0 aslist:bg-transparent aslist:py-4 aslist:shadow-none aslist:hover:translate-y-0">
      <a [routerLink]="['/business', e().slug]" (click)="markTransition($event)" class="absolute inset-0 z-[1] rounded-3xl" [attr.aria-label]="e().name + ', ' + categoryLabel() + ' in ' + e().city"></a>
      <div class="relative aslist:static aslist:shrink-0">
        <app-cover class="aspect-[16/10] aslist:h-28 aslist:w-28 aslist:rounded-xl sm:aslist:h-36 sm:aslist:w-44" [sizes]="sizes()" [src]="e().photo" [alt]="e().name" [category]="e().category" [seed]="e().id" [attr.data-vt]="e().slug" />
        <div class="absolute left-3 top-3 flex flex-wrap gap-1.5 aslist:hidden">
          @if (open() === true) {
            <span class="apneyy-badge bg-white/95 text-green-800 shadow-sm"><span class="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-green-600"></span>Open now</span>
          } @else if (open() === false && status()) {
            <span class="apneyy-badge bg-white/95 text-ink-2 shadow-sm">{{ status() }}</span>
          }
          @if (miles() != null) {
            <span class="apneyy-badge bg-ink/75 text-white">{{ milesLabel() }}</span>
          }
        </div>
        <div class="absolute right-3 top-3 z-[2] aslist:right-0 aslist:top-3">
          <app-save-button [businessId]="e().id" [name]="e().name" />
        </div>
        @if (e().logo) {
          <img [src]="e().logo" alt="" class="aslist:hidden absolute -bottom-5 left-4 h-12 w-12 rounded-xl border-2 border-white bg-white object-cover shadow-md" loading="lazy" width="48" height="48" />
        }
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-2.5 p-4 aslist:gap-1.5 aslist:!p-0" [class.pt-7]="e().logo">
        <div class="aslist:pr-12">
          <div class="flex items-start justify-between gap-3">
            <h3 class="font-display text-lg font-bold leading-snug text-ink transition group-hover:text-brand aslist:line-clamp-2 aslist:text-[17px]">{{ e().name }}</h3>
            @if (features().listingPrice && e().priceRange) {
              <span class="mt-0.5 shrink-0 text-sm font-semibold text-ink-3" [attr.aria-label]="'Price ' + e().priceRange">{{ e().priceRange }}</span>
            }
          </div>
          @if (e().nameNative) {
            <p class="text-sm text-ink-3">{{ e().nameNative }}</p>
          }
          <p class="mt-0.5 hidden text-sm leading-snug text-ink-3 aslist:block">{{ place() }}</p>
          <p class="mt-0.5 text-sm text-ink-2 aslist:hidden"><app-icon class="mr-0.5 text-ink-3" [name]="categoryIcon()" /> {{ categoryLabel() }} <span class="text-ink-4">·</span> {{ e().city }}, {{ e().state }}</p>
          <app-rating class="mt-1.5 aslist:hidden" [rating]="e().rating" [slug]="e().slug" />
        </div>
        @if (languages().length) {
          <div class="flex flex-wrap gap-1.5">
            @for (l of languages(); track l) { <span class="apneyy-badge border border-brand-border bg-brand-light text-brand-ink">{{ l }}</span> }
          </div>
        }
        <div class="hidden flex-col items-start gap-1.5 aslist:flex">
          <app-rating [rating]="e().rating" [slug]="e().slug" />
          <p class="text-[13px] text-ink-2">
            <app-icon class="mr-0.5 text-ink-3" [name]="categoryIcon()" /> {{ categoryLabel() }}
            @if (miles() != null) { <span class="text-ink-4">·</span> {{ milesLabel() }} }
            @if (open() === true) { <span class="text-ink-4">·</span> <span class="font-semibold text-green-800">Open now</span> }
            @else if (open() === false && status()) { <span class="text-ink-4">·</span> {{ status() }} }
          </p>
        </div>
        @if (!compact() && e().summary) {
          <p class="aslist:hidden sm:aslist:[display:-webkit-box] line-clamp-2 text-sm leading-relaxed text-ink-3">{{ e().summary }}</p>
        }
        @if (chips().length) {
          <div class="mt-auto flex flex-wrap gap-1.5 pt-1 aslist:hidden">
            @for (chip of chips(); track chip) {
              <span class="rounded-full bg-sunk px-2.5 py-1 text-xs font-medium text-ink-2">{{ chip }}</span>
            }
          </div>
        }
        @if (e().phone || e().claimable) {
          <div class="flex flex-wrap gap-2 pt-0.5" [class.mt-auto]="!chips().length">
            @if (e().phone) {
              <a [href]="'tel:' + e().phone" (click)="leads.count(e().id, 'call')" class="relative z-[2] hidden h-10 items-center gap-2 rounded-2xl border border-brand bg-white px-6 text-sm font-semibold text-brand transition hover:bg-brand-light active:scale-[.98] aslist:inline-flex" [attr.aria-label]="'Call ' + e().name"><app-icon name="phone" /> Call</a>
            }
            @if (e().claimable) {
              <a [href]="claimUrl()" rel="nofollow" class="apneyy-claim">Claim this business</a>
            }
          </div>
        }
      </div>
    </article>
  `,
})
export class BusinessCardComponent {
  readonly features = inject(FeaturesService).flags;
  readonly e = input.required<DirectoryEntry>({ alias: 'entry' });
  readonly miles = input<number | null>(null);
  readonly compact = input(false);
  readonly languages = computed(() => {
    const all = otherLanguages(this.e().languages);
    return [...all.slice(0, 3).map(l => `${l} spoken`), ...(all.length > 3 ? [`+${all.length - 3} more`] : [])];
  });
  /** In a `.listings` grid, where the shopper can switch between list and tiles. */
  readonly switchable = input(false);

  readonly claimUrl = computed(() => claimUrl(this.e().id));
  readonly leads = inject(LeadsService);
  private readonly cats = inject(CategoryService);
  private readonly views = inject(ListingViewService);
  /** The list's photo is small, so it doesn't need the big file. */
  readonly sizes = computed(() => {
    if (this.switchable() && this.views.view() === 'list') return '(min-width: 640px) 11rem, 7rem';
    return '(min-width: 1024px) 24rem, (min-width: 640px) 50vw, 90vw';
  });
  readonly place = computed(() => {
    const e = this.e();
    return e.street ? `${e.street}, ${e.city}` : `${e.city}, ${e.state}`;
  });
  readonly categoryLabel = computed(() => this.cats.label(this.e().category));
  readonly categoryIcon = computed(() => this.cats.icon(this.e().category));
  readonly open = computed(() => isOpenNow(this.e().hours, this.e().timezone));
  readonly status = computed(() => statusLine(this.e().hours, this.e().timezone));
  readonly milesLabel = computed(() => {
    const m = this.miles();
    return m == null ? '' : m < 0.2 ? 'Nearby' : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi`;
  });
  readonly chips = computed(() =>
    [...this.e().dietary.slice(0, 2).map(d => labelFor(DIETARY, d)), ...this.e().tags].slice(0, this.compact() ? 3 : 4)
  );

  /** Lets the photo morph into the business page header (View Transitions). */
  markTransition(ev: MouseEvent): void {
    const card = (ev.currentTarget as HTMLElement).parentElement;
    document.querySelectorAll<HTMLElement>('[style*="view-transition-name: business-hero"]').forEach(el => el.style.removeProperty('view-transition-name'));
    const cover = card?.querySelector<HTMLElement>('app-cover');
    cover?.style.setProperty('view-transition-name', 'business-hero');
  }
}
