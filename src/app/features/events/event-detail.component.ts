import { countryOf } from '../../core/constants/geography.constant';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EventService } from '../../core/events/event.service';
import { CommunityEvent, EVENT_CATEGORY_ICONS, categoryLabel, formatEventWhen, toIcs } from '../../core/events/event.model';
import { LocationService } from '../../core/ui/location.service';
import { SeoService } from '../../core/seo/seo.service';
import { distanceMiles } from '../../core/util/text.util';
import { IconComponent } from '../../shared/icon.component';

/** One community event, with directions, organizer contact and add-to-calendar. */
@Component({
  selector: 'app-event-detail',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="apneyy-container max-w-5xl py-8 sm:py-10">
      <a routerLink="/events" class="text-sm font-semibold text-ink-3 hover:text-brand">← All events</a>
      @if (loading()) {
        <div class="mt-6 aspect-video animate-pulse rounded-3xl bg-sunk"></div>
      } @else {
      @if (event(); as e) {
        @if (ended()) {
          <p class="mt-4 rounded-2xl bg-sunk px-4 py-3 text-sm text-ink-2">This event has ended.</p>
        }
        <div class="mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#fff4d6] via-[#ffe6c7] to-[#fbd6c4]">
          @if (e.photo) {
            <img [src]="e.photo" [alt]="e.title" class="aspect-video w-full object-cover" />
          } @else {
            <div class="grid aspect-[21/9] place-items-center text-7xl text-brand/60"><app-icon [name]="icon()" /></div>
          }
        </div>
        <div class="mt-6 grid gap-8 lg:grid-cols-[1fr_20rem]">
          <div>
            <span class="flex items-center gap-1.5 text-sm font-semibold text-saffron-ink"><app-icon [name]="icon()" /> {{ label() }}</span>
            <h1 class="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">{{ e.title }}</h1>
            <div class="mt-4 space-y-2 text-ink-2">
              <p class="flex items-start gap-2"><app-icon name="clock" class="mt-1 text-brand" /> {{ when() }}</p>
              <p class="flex items-start gap-2">
                <app-icon name="map-pin" class="mt-1 text-brand" />
                <span>
                  <span class="font-semibold text-ink">{{ e.venue.name }}</span><br />
                  {{ e.venue.line1 ? e.venue.line1 + ', ' : '' }}{{ e.venue.city }}, {{ e.venue.state }} {{ e.venue.postalCode }}
                  @if (milesLabel()) { <span class="text-ink-3"> · {{ milesLabel() }}</span> }
                </span>
              </p>
              @if (e.price) { <p class="flex items-start gap-2"><app-icon name="ticket" class="mt-1 text-brand" /> {{ e.price }}</p> }
            </div>
            @if (e.description) {
              <h2 class="mt-8 font-display text-xl font-bold">About this event</h2>
              <p class="mt-2 whitespace-pre-line leading-relaxed text-ink-2">{{ e.description }}</p>
            }
          </div>
          <aside class="space-y-3">
            <div class="rounded-3xl border border-line bg-white p-5">
              <div class="flex flex-col gap-2">
                @if (e.ticketUrl) { <a [href]="safeUrl(e.ticketUrl)" target="_blank" rel="noopener nofollow" class="apneyy-btn-primary justify-center"><app-icon name="ticket" /> Tickets / RSVP</a> }
                <a [href]="directions()" target="_blank" rel="noopener" class="apneyy-btn-outline justify-center"><app-icon name="navigation" /> Directions</a>
                @if (!ended()) { <button type="button" class="apneyy-btn-outline justify-center" (click)="addToCalendar(e)"><app-icon name="calendar-plus" /> Add to calendar</button> }
                <button type="button" class="apneyy-btn-ghost justify-center" (click)="share(e)"><app-icon name="share-2" /> Share</button>
              </div>
            </div>
            <div class="rounded-3xl border border-line bg-white p-5">
              <h2 class="text-sm font-bold uppercase tracking-wide text-ink-3">Organizer</h2>
              <p class="mt-1 font-semibold text-ink">{{ e.organizer.name }}</p>
              <div class="mt-3 space-y-2 text-sm">
                @if (e.organizer.phone) { <a [href]="tel(e.organizer.phone)" class="flex items-center gap-2 text-ink-2 hover:text-brand"><app-icon name="phone" /> {{ e.organizer.phone }}</a> }
                @if (e.organizer.email) { <a [href]="'mailto:' + e.organizer.email" class="flex items-center gap-2 break-all text-ink-2 hover:text-brand"><app-icon name="mail" /> {{ e.organizer.email }}</a> }
                @if (e.organizer.website) { <a [href]="safeUrl(e.organizer.website)" target="_blank" rel="noopener nofollow" class="flex items-center gap-2 break-all text-ink-2 hover:text-brand"><app-icon name="globe" /> Website</a> }
              </div>
            </div>
            <p class="px-1 text-xs text-ink-3">Details come from the organizer and were checked by the Apneyy team. Confirm with the organizer before you go.</p>
          </aside>
        </div>
      } @else {
        <div class="mt-10 text-center">
          <h1 class="font-display text-3xl font-bold">Event not found</h1>
          <p class="mt-2 text-ink-2">It may have ended or been taken down.</p>
          <a routerLink="/events" class="apneyy-btn-primary mt-5">See upcoming events</a>
        </div>
      }
      }
    </div>
  `,
})
export class EventDetailComponent {
  private readonly events = inject(EventService);
  private readonly seo = inject(SeoService);
  private readonly geo = inject(LocationService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly event = signal<CommunityEvent | null>(null);
  readonly loading = signal(true);

  readonly icon = computed(() => EVENT_CATEGORY_ICONS[this.event()?.category ?? 'other'] ?? 'calendar');
  readonly label = computed(() => categoryLabel(this.event()?.category ?? 'other'));
  readonly when = computed(() => {
    const e = this.event();
    return e ? formatEventWhen(e.startAt, e.endAt, e.timezone) : '';
  });
  readonly ended = computed(() => !!this.event() && this.event()!.endAt.getTime() < Date.now());
  readonly miles = computed(() => {
    const e = this.event();
    const here = this.geo.origin();
    return e && here ? distanceMiles(here, e.venue) : null;
  });
  readonly milesLabel = computed(() => {
    const m = this.miles();
    return m == null ? '' : m < 1 ? 'under a mile away' : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi away`;
  });
  readonly directions = computed(() => {
    const e = this.event();
    if (!e) return '';
    const q = e.venue.lat != null ? `${e.venue.lat},${e.venue.lng}` : [e.venue.name, e.venue.line1, e.venue.city, e.venue.state, e.venue.postalCode].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  });

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    void this.events.get(id).then(e => {
      const live = e && e.status === 'verified' ? e : null;
      this.event.set(live);
      this.loading.set(false);
      this.setSeo(id, live);
    });
  }

  tel(phone: string): string {
    return 'tel:' + phone.replace(/[^\d+]/g, '');
  }

  safeUrl(u: string): string {
    const url = /^https?:\/\//i.test(u) ? u : `https://${u}`;
    return /^https?:\/\/[^\s]+$/i.test(url) ? url : '#';
  }

  addToCalendar(e: CommunityEvent): void {
    if (!this.browser) return;
    const blob = new Blob([toIcs(e, this.seo.pageUrl(`/events/${e.id}`))], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${e.title.replace(/[^\w]+/g, '-').toLowerCase().slice(0, 60) || 'event'}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async share(e: CommunityEvent): Promise<void> {
    const url = this.seo.pageUrl(`/events/${e.id}`);
    try {
      if (navigator.share) await navigator.share({ title: e.title, url });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* cancelled */
    }
  }

  private setSeo(id: string, e: CommunityEvent | null): void {
    if (!e) {
      this.seo.set({ title: 'Event not found', description: 'This event has ended or was taken down.', path: `/events/${id}`, noindex: true });
      return;
    }
    this.seo.set({
      title: `${e.title} · ${e.venue.city}, ${e.venue.state}`,
      description: `${formatEventWhen(e.startAt, e.endAt, e.timezone)} at ${e.venue.name}, ${e.venue.city}. ${e.description}`,
      path: `/events/${id}`,
      image: e.photo || undefined,
      noindex: e.endAt.getTime() < Date.now(),
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Event',
        name: e.title,
        startDate: e.startAt.toISOString(),
        endDate: e.endAt.toISOString(),
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        description: e.description || undefined,
        image: e.photo ? [e.photo] : undefined,
        location: {
          '@type': 'Place',
          name: e.venue.name,
          address: { '@type': 'PostalAddress', streetAddress: e.venue.line1 || undefined, addressLocality: e.venue.city, addressRegion: e.venue.state, postalCode: e.venue.postalCode || undefined, addressCountry: countryOf(e.venue.state) },
        },
        organizer: { '@type': 'Organization', name: e.organizer.name, url: e.organizer.website ? this.safeUrl(e.organizer.website) : undefined },
      },
    });
  }
}
