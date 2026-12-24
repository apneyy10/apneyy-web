import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { ApiService } from '../../core/api/api.service';
import { FeaturesService } from '../../core/ui/features.service';

interface Offer {
  title: string;
  details: string;
  endsOn: string;
}

/** Offers running today. Read live because this page is built ahead of time. Also counts the page view for the owner's report. */
@Component({
  selector: 'app-offers',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (offers().length) {
      <section class="mb-10">
        <h2 class="font-display text-2xl font-bold">Offers</h2>
        <ul class="mt-4 grid gap-3 sm:grid-cols-2">
          @for (o of offers(); track $index) {
            <li class="rounded-2xl border border-line bg-saffron-light/50 p-4">
              <p class="font-semibold text-ink">{{ o.title }}</p>
              @if (o.details) { <p class="mt-1 whitespace-pre-line text-sm text-ink-2">{{ o.details }}</p> }
              @if (o.endsOn) { <p class="mt-2 text-xs text-ink-3">Until {{ day(o.endsOn) }}</p> }
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class OffersComponent {
  readonly businessId = input.required<string>();
  private readonly api = inject(ApiService);
  private readonly on = inject(FeaturesService).paidPlan;
  readonly offers = signal<Offer[]>([]);
  private counted = '';

  constructor() {
    effect(() => {
      const id = this.businessId();
      const on = this.on();
      untracked(() => void this.load(id, on));
    });
  }

  private async load(id: string, on: boolean): Promise<void> {
    this.offers.set([]);
    if (!on) return;
    if (this.counted !== id) {
      this.counted = id;
      void this.api.post(`/public/businesses/${encodeURIComponent(id)}/seen`, { kind: 'view' }).catch(() => undefined);
    }
    const items = await this.api.get<{ items: Offer[] }>(`/public/businesses/${encodeURIComponent(id)}/offers`).then(r => r.items, () => []);
    if (id === this.businessId()) this.offers.set(items);
  }

  day(date: string): string {
    return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  }
}
