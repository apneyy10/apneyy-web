import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center gap-2">
      <img src="/logo-a.png" alt="" [attr.width]="size()" [attr.height]="size()" class="shrink-0 object-contain" />
      <span class="font-display text-[22px] font-bold leading-none tracking-tight" [class.text-white]="inverse()" [class.text-brand]="!inverse()">apneyy</span>
    </span>
  `,
})
export class LogoComponent {
  readonly size = input(30);
  readonly inverse = input(false);
}
