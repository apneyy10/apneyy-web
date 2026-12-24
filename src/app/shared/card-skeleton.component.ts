import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-card-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    <div class="overflow-hidden rounded-3xl border border-line bg-white aslist:flex aslist:gap-4 aslist:rounded-none aslist:border-0 aslist:bg-transparent aslist:py-4">
      <div class="skeleton aspect-[16/10] !rounded-none aslist:h-28 aslist:w-28 aslist:shrink-0 aslist:!rounded-xl sm:aslist:h-36 sm:aslist:w-44"></div>
      <div class="space-y-3 p-4 aslist:flex-1 aslist:p-0">
        <div class="skeleton h-5 w-2/3"></div>
        <div class="skeleton h-4 w-1/2"></div>
        <div class="skeleton h-4 w-full"></div>
        <div class="flex gap-2"><div class="skeleton h-6 w-16 !rounded-full"></div><div class="skeleton h-6 w-20 !rounded-full"></div></div>
      </div>
    </div>
  `,
})
export class CardSkeletonComponent {}
