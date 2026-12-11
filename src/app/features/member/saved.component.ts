import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SavedService } from '../../core/member/saved.service';
import { AuthService } from '../../core/auth/auth.service';
import { SeoService } from '../../core/seo/seo.service';
import { SavedListComponent } from './saved-list.component';

/**
 * Saved businesses for visitors who are not signed in (kept in this browser).
 * Signed-in shoppers see their saved list on My profile, so they are sent there.
 */
@Component({
  selector: 'app-saved',
  standalone: true,
  imports: [RouterLink, SavedListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="apneyy-container py-12">
      <p class="apneyy-eyebrow">Your list</p>
      <h1 class="mt-1 font-display text-4xl font-bold tracking-tight">Saved businesses</h1>
      @if (auth.ready() && !auth.signedIn() && saved.count()) {
        <div class="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-saffron-light px-5 py-4 text-sm text-saffron-ink">
          <span>These are saved in this browser only.</span>
          <a routerLink="/signup" [queryParams]="{ next: '/profile' }" class="font-semibold underline">Create a free account</a> to keep them on every device.
        </div>
      }
      <div class="mt-8"><app-saved-list /></div>
    </div>
  `,
})
export class SavedComponent {
  readonly auth = inject(AuthService);
  readonly saved = inject(SavedService);

  constructor() {
    inject(SeoService).set({ title: 'Saved businesses', description: 'Your saved businesses on Apneyy.', path: '/saved', noindex: true });
    const router = inject(Router);
    effect(() => {
      if (this.auth.ready() && this.auth.signedIn()) void router.navigate(['/profile'], { fragment: 'saved', replaceUrl: true });
    });
  }
}
