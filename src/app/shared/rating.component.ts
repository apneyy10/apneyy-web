import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Rating } from '../core/models/directory.model';
import { IconComponent } from './icon.component';

/** The Apneyy rating of a business, or "No rating yet". Shows nothing while the rating isn't known. */
@Component({
  selector: 'app-rating',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block text-sm' },
  template: `
    @if (rating(); as r) {
      <span class="flex items-center gap-2 text-ink-2">
        <span class="inline-flex items-center gap-1 rounded-md bg-apneyyGreen px-2 py-0.5 text-[13px] font-bold text-white" role="img" [attr.aria-label]="r.average.toFixed(1) + ' out of 5 stars'">{{ r.average.toFixed(1) }} <svg class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" /></svg></span>
        {{ r.count.toLocaleString('en-US') }} {{ r.count === 1 ? 'rating' : 'ratings' }}
      </span>
    } @else if (rating() === null) {
      <span class="flex flex-col items-start gap-1.5">
        <span class="apneyy-no-rating"><app-icon name="star" [stroke]="2.5" /> No rating yet</span>
        @if (slug()) {
          <!-- Above the link that covers the whole card. -->
          <a class="apneyy-first-review relative z-[2]" [routerLink]="['/business', slug()]" fragment="write-review"><app-icon name="pen-line" /> Be the first one to review</a>
        }
      </span>
    }
  `,
})
export class RatingComponent {
  readonly rating = input<Rating | null | undefined>();
  /** The business's slug, to also invite the first review. */
  readonly slug = input('');
}
