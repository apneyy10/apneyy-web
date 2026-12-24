import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ListingViewService } from '../core/ui/listing-view.service';
import { IconComponent } from './icon.component';

/** Switches listings between a list and tiles. */
@Component({
  selector: 'app-view-toggle',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ml-auto inline-flex sm:ml-0' },
  template: `
    <div class="inline-flex rounded-full border border-line bg-white p-0.5" role="group" aria-label="Show listings as">
      @for (o of options; track o.view) {
        <button type="button" class="grid h-9 w-10 place-items-center rounded-full text-lg transition"
          [class]="views.view() === o.view ? 'bg-brand-light text-brand' : 'text-ink-3 hover:text-ink'"
          [attr.aria-pressed]="views.view() === o.view" [attr.aria-label]="o.label" [title]="o.label" (click)="views.set(o.view)">
          <app-icon [name]="o.icon" />
        </button>
      }
    </div>
  `,
})
export class ViewToggleComponent {
  readonly views = inject(ListingViewService);
  readonly options = [
    { view: 'list', label: 'List view', icon: 'list' },
    { view: 'tile', label: 'Tile view', icon: 'layout-grid' },
  ] as const;
}
