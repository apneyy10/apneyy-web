import { ChangeDetectionStrategy, Component, OnDestroy, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { EventService } from '../../core/events/event.service';
import { CommunityEvent, EVENT_CATEGORIES, EVENT_STATUS_LABELS } from '../../core/events/event.model';
import { LocationService } from '../../core/ui/location.service';
import { AuthService } from '../../core/auth/auth.service';
import { SeoService } from '../../core/seo/seo.service';
import { ToastService } from '../../core/ui/toast.service';
import { askedPage, hydrated } from '../../core/util/hydrated';
import { pageCount, pageOf } from '../../core/util/pages.util';
import { distanceMiles, fold, plural } from '../../core/util/text.util';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';
import { EventCardComponent } from './event-card.component';

type When = 'any' | 'today' | 'weekend' | 'week' | 'month';
type Sort = 'nearest' | 'soonest';

const WHEN: { id: When; label: string }[] = [
  { id: 'any', label: 'Any time' },
  { id: 'today', label: 'Today' },
  { id: 'weekend', label: 'This weekend' },
  { id: 'week', label: 'Next 7 days' },
  { id: 'month', label: 'Next 30 days' },
];

const RADII = [10, 25, 50, 100, 0];

/** Upcoming community events, nearest and soonest first. */
@Component({
  selector: 'app-events',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, EventCardComponent, PagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="apneyy-container py-10 sm:py-12">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="apneyy-eyebrow">Community</p>
          <h1 class="mt-1 font-display text-4xl font-bold tracking-tight">Events near you</h1>
          <p class="mt-2 max-w-2xl text-ink-2">Festivals, melas, concerts, poojas, markets and meetups happening around you. Every event is checked by our team before it goes up.</p>
        </div>
        <a routerLink="/events/new" class="apneyy-btn-primary"><app-icon name="calendar-plus" class="text-lg" /> Submit an event</a>
      </div>

      <div class="mt-8 flex flex-wrap items-center gap-2">
        <div class="relative min-w-[14rem] flex-1 sm:max-w-sm">
          <app-icon name="map-pin" class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-saffron-ink" />
          <input class="apneyy-input !py-2.5 !pl-10" [placeholder]="origin() && !where() ? 'Near your current location' : 'City, state or ZIP'" [ngModel]="where()" (ngModelChange)="where.set($event)" aria-label="Where" />
        </div>
        @if (geo.supported) {
          <button type="button" class="apneyy-btn-outline !py-2.5" (click)="useLocation()" [class.animate-pulse]="geo.locating()" [class.!border-brand]="!!origin() && !where()">
            <app-icon name="navigation" /> {{ origin() ? 'Using your location' : 'Use my current location' }}
          </button>
        }
        @if (origin() && !where()) {
          <select class="apneyy-select !w-auto !py-2.5" aria-label="Distance" [ngModel]="radius()" (ngModelChange)="radius.set(+$event)">
            @for (r of radii; track r) { <option [value]="r">{{ r ? 'Within ' + r + ' miles' : 'Any distance' }}</option> }
          </select>
          <select class="apneyy-select !w-auto !py-2.5" aria-label="Sort" [ngModel]="sort()" (ngModelChange)="sort.set($event)">
            <option value="nearest">Nearest first</option>
            <option value="soonest">Soonest first</option>
          </select>
        }
        <select class="apneyy-select !w-auto !py-2.5" aria-label="Type of event" [ngModel]="category()" (ngModelChange)="category.set($event)">
          <option value="">All types</option>
          @for (c of categories; track c.id) { <option [value]="c.id">{{ c.label }}</option> }
        </select>
      </div>
      <div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="When">
        @for (w of whenOptions; track w.id) {
          <button type="button" class="apneyy-chip" [class.!border-brand]="when() === w.id" [class.!bg-brand-light]="when() === w.id" [class.!text-brand]="when() === w.id" [attr.aria-pressed]="when() === w.id" (click)="when.set(w.id)">{{ w.label }}</button>
        }
      </div>

      <p class="mt-6 text-sm text-ink-3" aria-live="polite">{{ summary() }}</p>

      @if (!events.loaded()) {
        <div class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          @for (i of [1, 2, 3]; track i) { <div class="h-80 animate-pulse rounded-3xl bg-sunk"></div> }
        </div>
      } @else if (shown().length) {
        <div id="events" tabindex="-1" class="mt-4 grid scroll-mt-24 gap-5 focus:outline-none sm:grid-cols-2 lg:grid-cols-3">
          @for (h of rows(); track h.event.id) {
            <app-event-card [event]="h.event" [miles]="h.miles" />
          }
        </div>
        <app-pager [page]="page()" [pages]="pages()" for="events" [params]="{}" />
      } @else {
        <div class="mt-4 rounded-3xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-saffron-light text-2xl text-saffron-ink"><app-icon name="calendar" /></span>
          <h2 class="mt-4 font-display text-2xl font-bold">{{ events.upcoming().length ? 'No events match' : 'No upcoming events yet' }}</h2>
          <p class="mx-auto mt-2 max-w-md text-ink-2">
            {{ events.upcoming().length ? 'Try a wider distance, another date or all types.' : 'Know about something happening in your area? Tell us and we’ll add it once our team has checked it.' }}
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-2">
            @if (events.upcoming().length) { <button type="button" class="apneyy-btn-outline" (click)="reset()">Clear filters</button> }
            <a routerLink="/events/new" class="apneyy-btn-primary">Submit an event</a>
          </div>
        </div>
      }

      @if (auth.signedIn() && mine().length) {
        <section class="mt-14" aria-labelledby="mine-h">
          <h2 id="mine-h" class="font-display text-2xl font-bold">Events you submitted</h2>
          <ul id="my-events" tabindex="-1" class="mt-4 scroll-mt-32 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white focus:outline-none">
            @for (e of myRows(); track e.id) {
              <li class="flex flex-wrap items-center gap-3 px-4 py-3">
                <div class="min-w-0 flex-1">
                  @if (e.status === 'verified') {
                    <a [routerLink]="['/events', e.id]" class="font-semibold hover:text-brand">{{ e.title }}</a>
                  } @else {
                    <span class="font-semibold">{{ e.title }}</span>
                  }
                  <p class="text-xs text-ink-3">{{ e.venue.city }}, {{ e.venue.state }} · {{ e.startAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: e.timezone }) }}</p>
                  @if (e.status === 'rejected' && e.statusNote) { <p class="mt-0.5 text-xs text-ink-3">Our team said: {{ e.statusNote }}</p> }
                </div>
                <span class="apneyy-badge" [class]="badge(e)">{{ statusLabel(e) }}</span>
                @if (e.status === 'pending') {
                  <button type="button" class="text-sm font-semibold text-brand hover:underline" (click)="withdraw(e)">Withdraw</button>
                }
              </li>
            }
          </ul>
          <app-pager [page]="myPage()" [pages]="myPages()" for="my-events" (go)="myAsked.set($event)" />
        </section>
      }
    </div>
  `,
})
export class EventsComponent implements OnDestroy {
  readonly events = inject(EventService);
  readonly geo = inject(LocationService);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly categories = EVENT_CATEGORIES;
  readonly whenOptions = WHEN;
  readonly radii = RADII;

  readonly origin = this.geo.origin;
  readonly where = signal('');
  readonly when = signal<When>('any');
  readonly category = signal('');
  readonly radius = signal(50);
  readonly sort = signal<Sort>('nearest');
  readonly mine = signal<CommunityEvent[]>([]);
  readonly myAsked = signal(1);
  readonly myPages = computed(() => pageCount(this.mine().length));
  readonly myPage = computed(() => Math.min(this.myAsked(), this.myPages()));
  readonly myRows = computed(() => pageOf(this.mine(), this.myPage()));

  /** Events after the filters, with miles from the shopper when we know where they are. */
  readonly shown = computed(() => {
    const here = this.where().trim() ? null : this.origin();
    const q = fold(this.where().trim());
    const range = whenRange(this.when());
    const cat = this.category();
    const radius = this.radius();
    let hits = this.events
      .upcoming()
      .filter(e => !cat || e.category === cat)
      .filter(e => !range || (e.startAt.getTime() < range[1] && e.endAt.getTime() >= range[0]))
      .filter(e => !q || fold(`${e.venue.city} ${e.venue.state} ${e.venue.postalCode} ${e.venue.name} ${e.title}`).includes(q))
      .map(event => ({ event, miles: here ? distanceMiles(here, event.venue) : null }));
    if (here) {
      if (radius) hits = hits.filter(h => h.miles == null || h.miles <= radius);
      if (this.sort() === 'nearest') {
        // Nearest first; events of the same distance band by date. Unknown locations last.
        hits.sort((a, b) => band(a.miles) - band(b.miles) || a.event.startAt.getTime() - b.event.startAt.getTime());
      }
    }
    return hits;
  });

  private readonly hydrated = hydrated(() => this.events.loaded());
  private readonly asked = askedPage(this.hydrated);
  readonly pages = computed(() => pageCount(this.shown().length));
  readonly page = computed(() => Math.min(this.asked(), this.pages()));
  readonly rows = computed(() => pageOf(this.shown(), this.page()));

  readonly summary = computed(() => {
    if (!this.events.loaded()) return 'Loading events…';
    const n = this.shown().length;
    const where = this.where().trim() ? ` matching “${this.where().trim()}”` : this.origin() ? (this.radius() ? ` within ${this.radius()} miles of you` : ' near you') : '';
    return `${plural(n, 'upcoming event')}${where}`;
  });

  constructor() {
    inject(SeoService).set({
      title: 'Community events near you',
      description: 'Find festivals, melas, concerts, poojas, markets and community meetups near you. Every event on Apneyy is checked by our team.',
      path: '/events',
    });
    void this.events.start();
    if (this.browser) {
      // Other filters make another list, which starts at its first page.
      const router = inject(Router);
      const filters = computed(() => JSON.stringify([this.where(), this.when(), this.category(), this.radius(), this.sort(), this.origin()]));
      let before = filters();
      effect(() => {
        const now = filters();
        if (now === before) return;
        before = now;
        if (untracked(this.asked) > 1) void router.navigate([], { replaceUrl: true });
      });
      effect(() => {
        if (this.auth.signedIn()) void this.loadMine();
        else this.mine.set([]);
      }, { allowSignalWrites: true });
    }
  }

  ngOnDestroy(): void {
    this.events.stop();
  }

  useLocation(): void {
    this.where.set('');
    void this.geo.locate().then(p => {
      if (!p) this.toast.show('We couldn’t get your location. Type a city or ZIP instead.', 'error');
      else this.sort.set('nearest');
    });
  }

  reset(): void {
    this.where.set('');
    this.when.set('any');
    this.category.set('');
    this.radius.set(0);
  }

  statusLabel(e: CommunityEvent): string {
    return e.status === 'verified' && e.endAt.getTime() < Date.now() ? 'Ended' : EVENT_STATUS_LABELS[e.status];
  }

  badge(e: CommunityEvent): string {
    return e.status === 'verified' ? 'bg-emerald-50 text-emerald-800' : e.status === 'rejected' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800';
  }

  async withdraw(e: CommunityEvent): Promise<void> {
    if (!confirm(`Withdraw “${e.title}”? It will be removed and our team won’t review it.`)) return;
    try {
      await this.events.withdraw(e.id);
      this.mine.update(list => list.filter(x => x.id !== e.id));
      this.toast.show('Event withdrawn.', 'success');
    } catch {
      this.toast.show('Couldn’t withdraw it. Please try again.', 'error');
    }
  }

  private async loadMine(): Promise<void> {
    try {
      this.mine.set(await this.events.mine());
    } catch {
      this.mine.set([]);
    }
  }
}

/** Distance bands so a slightly closer event next month doesn't jump ahead of one this weekend. */
function band(miles: number | null): number {
  if (miles == null) return 99;
  return miles <= 5 ? 0 : miles <= 15 ? 1 : miles <= 30 ? 2 : miles <= 60 ? 3 : miles <= 120 ? 4 : 5;
}

/** [from, to) in ms for the "When" chips, in the shopper's own time zone. */
export function whenRange(w: When, now = new Date()): [number, number] | null {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const add = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  switch (w) {
    case 'today':
      return [now.getTime(), add(day, 1).getTime()];
    case 'weekend': {
      const dow = day.getDay(); // 0 Sun .. 6 Sat
      const fri = dow === 0 ? add(day, -2) : add(day, 5 - dow);
      const start = new Date(fri.getFullYear(), fri.getMonth(), fri.getDate(), 17);
      return [Math.max(now.getTime(), start.getTime()), add(fri, 3).getTime()];
    }
    case 'week':
      return [now.getTime(), add(day, 8).getTime()];
    case 'month':
      return [now.getTime(), add(day, 31).getTime()];
    default:
      return null;
  }
}
