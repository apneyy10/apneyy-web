import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ApiService } from '../../core/api/api.service';
import { fromApiListing, toEntry } from '../../core/data/live-business';
import { DirectoryEntry } from '../../core/models/directory.model';
import { FeaturesService } from '../../core/ui/features.service';
import { SearchFilters, parseWhere, searchTerms } from '../../core/util/search.util';
import { BusinessCardComponent } from '../../shared/business-card.component';

/**
 * Paid listings that fit the search, clearly labelled and apart from the normal results.
 * Shows nothing while the paid plan is switched off.
 */
@Component({
  selector: 'app-sponsored',
  standalone: true,
  imports: [BusinessCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entries().length) {
      <section class="mb-8 rounded-3xl bg-saffron-light/50 p-4 sm:p-5" aria-label="Sponsored businesses">
        <p class="mb-3 text-xs font-bold uppercase tracking-wider text-ink-2">Sponsored</p>
        <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          @for (e of entries(); track e.id) { <app-business-card [entry]="e" [compact]="true" /> }
        </div>
      </section>
    }
  `,
})
export class SponsoredComponent {
  readonly filters = input.required<SearchFilters>();
  private readonly api = inject(ApiService);
  private readonly on = inject(FeaturesService).paidPlan;
  readonly entries = signal<DirectoryEntry[]>([]);
  private latest = 0;

  /** What to ask for, or null when the search has filters a sponsored listing might not meet. */
  private readonly ask = computed(
    () => {
      const f = this.filters();
      if (!this.on() || f.group || f.categories.length > 1 || f.languages.length || f.dietary.length || f.services.length || f.price.length || f.openNow) return null;
      const { city, state, zip } = parseWhere(f.where);
      return { q: searchTerms(f.q).join(' ').slice(0, 100), category: f.categories[0] ?? '', city, state, zip };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
  );

  constructor() {
    effect(() => {
      const ask = this.ask();
      untracked(() => void this.load(ask));
    });
  }

  private async load(ask: Record<string, string> | null): Promise<void> {
    const run = ++this.latest;
    if (!ask) return this.entries.set([]);
    const found = await this.api.get<{ items: Record<string, unknown>[] }>('/public/sponsored', ask).then(r => r.items, () => []);
    if (run === this.latest) this.entries.set(found.map(d => toEntry(fromApiListing(d))));
  }
}
