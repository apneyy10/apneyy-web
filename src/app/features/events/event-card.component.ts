import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommunityEvent, EVENT_CATEGORY_ICONS, categoryLabel, formatEventWhen } from '../../core/events/event.model';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-event-card',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let e = event();
    <a [routerLink]="['/events', e.id]" class="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lift">
      <div class="relative aspect-video overflow-hidden bg-gradient-to-br from-[#fff4d6] via-[#ffe6c7] to-[#fbd6c4]">
        @if (e.photo) {
          <img [src]="e.photo" alt="" loading="lazy" class="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        } @else {
          <span class="absolute inset-0 grid place-items-center text-5xl text-brand/60"><app-icon [name]="icon()" /></span>
        }
        <span class="absolute left-3 top-3 grid w-14 place-items-center rounded-2xl bg-white/95 py-1.5 text-center shadow-card">
          <span class="text-[11px] font-bold uppercase tracking-wide text-brand">{{ month() }}</span>
          <span class="font-display text-2xl font-bold leading-none text-ink">{{ day() }}</span>
        </span>
        @if (miles() != null) {
          <span class="absolute bottom-3 right-3 rounded-full bg-ink/80 px-2.5 py-1 text-xs font-semibold text-white">{{ distance() }}</span>
        }
      </div>
      <div class="flex flex-1 flex-col p-4">
        <span class="flex items-center gap-1.5 text-xs font-semibold text-saffron-ink"><app-icon [name]="icon()" /> {{ label() }}@if (e.price) { · {{ e.price }} }</span>
        <h3 class="mt-1 font-display text-lg font-bold leading-snug text-ink group-hover:text-brand">{{ e.title }}</h3>
        <p class="mt-2 flex items-start gap-1.5 text-sm text-ink-2"><app-icon name="clock" class="mt-0.5 text-ink-3" /> {{ when() }}</p>
        <p class="mt-1 flex items-start gap-1.5 text-sm text-ink-2"><app-icon name="map-pin" class="mt-0.5 text-ink-3" /> {{ e.venue.name }}, {{ e.venue.city }}, {{ e.venue.state }}</p>
      </div>
    </a>
  `,
})
export class EventCardComponent {
  readonly event = input.required<CommunityEvent>();
  readonly miles = input<number | null>(null);

  readonly icon = computed(() => EVENT_CATEGORY_ICONS[this.event().category] ?? 'calendar');
  readonly label = computed(() => categoryLabel(this.event().category));
  readonly when = computed(() => formatEventWhen(this.event().startAt, this.event().endAt, this.event().timezone));
  readonly month = computed(() => this.event().startAt.toLocaleDateString('en-US', { month: 'short', timeZone: this.event().timezone }));
  readonly day = computed(() => this.event().startAt.toLocaleDateString('en-US', { day: 'numeric', timeZone: this.event().timezone }));
  readonly distance = computed(() => {
    const m = this.miles();
    return m == null ? '' : m < 1 ? 'Under a mile' : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi away`;
  });
}
