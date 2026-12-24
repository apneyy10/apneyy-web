import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { SearchService } from '../../core/data/search.service';
import { DirectoryEntry } from '../../core/models/directory.model';
import { FeaturesService } from '../../core/ui/features.service';
import { SearchFilters, toParams } from '../../core/util/search.util';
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
  private readonly api = inject(SearchService);
  private readonly on = inject(FeaturesService).paidPlan;
  readonly entries = signal<DirectoryEntry[]>([]);
  private latest = 0;

  /** The search without its order, or null while the plan is off. */
  private readonly ask = computed(() => (this.on() ? toParams({ ...this.filters(), sort: 'relevance' }) : null), {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });

  constructor() {
    effect(() => {
      const ask = this.ask();
      untracked(() => void this.load(ask));
    });
  }

  private async load(ask: Record<string, string> | null): Promise<void> {
    const run = ++this.latest;
    if (!ask) return this.entries.set([]);
    const found = await this.api.sponsored(ask).catch(() => []);
    if (run === this.latest) this.entries.set(found);
  }
}
