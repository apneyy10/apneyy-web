import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center gap-2">
      <img [src]="inverse() ? '/logo-mark-white.png' : '/logo-mark.png'" alt="" [attr.width]="size()" [attr.height]="height()" class="shrink-0" />
      <span class="font-display text-[22px] font-bold leading-none tracking-tight" [class.text-white]="inverse()" [class.text-logo]="!inverse()">apneyy</span>
    </span>
  `,
})
export class LogoComponent {
  /** Width of the "A" in px. The mark is 240 x 158. */
  readonly size = input(38);
  readonly height = computed(() => Math.round((this.size() * 158) / 240));
  readonly inverse = input(false);
}
