import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LogoComponent } from './logo.component';
import { CategoryService } from '../core/data/category.service';
import { HOME_TOUR, SEARCH_TOUR, TourService } from '../core/ui/tour.service';
import { environment } from '../../environments/environment';
import { Router } from '@angular/router';
import { IconComponent } from './icon.component';
import { FeaturesService } from '../core/ui/features.service';
import { COVERAGE } from '../core/seo/coverage';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink, LogoComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="mt-24 bg-ink text-white/80">
      <div class="apneyy-container grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <app-logo [inverse]="true" />
          <p class="mt-4 max-w-xs text-sm leading-relaxed text-white/70">Apneyy means “our own”. Find shops, services, restaurants and community spaces across {{ coverage }}, all in one place.</p>
          <div class="mt-5 flex flex-wrap gap-2.5">
            <a [href]="businessUrl + 'find/'" class="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">Claim your business →</a>
            <a [href]="businessUrl" class="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20">List your business free →</a>
          </div>
        </div>
        <div>
          <h2 class="text-sm font-bold uppercase tracking-[.14em] text-saffron">Explore</h2>
          <ul class="mt-4 space-y-2.5 text-sm">
            @for (g of cats.groups(); track g.id) {
              <li><a routerLink="/search" [queryParams]="{ group: g.id }" class="hover:text-white">{{ g.label }}</a></li>
            }
          </ul>
        </div>
        <div>
          <h2 class="text-sm font-bold uppercase tracking-[.14em] text-saffron">Apneyy</h2>
          <ul class="mt-4 space-y-2.5 text-sm">
            <li><a routerLink="/about" class="hover:text-white">About us</a></li>
            <li><a routerLink="/categories" class="hover:text-white">All categories</a></li>
            @if (features().navCities) { <li><a routerLink="/cities" class="hover:text-white">All cities</a></li> }
            <li><a [href]="'mailto:' + email" class="hover:text-white">Contact</a></li>
          </ul>
        </div>
        <div>
          <h2 class="text-sm font-bold uppercase tracking-[.14em] text-saffron">Help</h2>
          <ul class="mt-4 space-y-2.5 text-sm">
            @if (tourEnabled()) {
              <li><button type="button" (click)="replayTour()" class="hover:text-white">Take the quick tour</button></li>
            }
            <li><a routerLink="/terms" class="hover:text-white">Terms of Service</a></li>
            <li><a routerLink="/privacy" class="hover:text-white">Privacy Policy</a></li>
            <li><a routerLink="/cookie-policy" class="hover:text-white">Cookie Policy</a></li>
            <li><a routerLink="/review-guidelines" class="hover:text-white">Review guidelines</a></li>
            <li><a routerLink="/copyright" class="hover:text-white">Copyright &amp; takedown</a></li>
            <li><a routerLink="/grievance" class="hover:text-white">Grievance &amp; legal notice</a></li>
          </ul>
        </div>
      </div>
      <div class="border-t border-white/10">
        <div class="apneyy-container flex flex-col gap-2 py-6 text-xs text-white/50 sm:flex-row sm:justify-between">
          <p>© {{ year }} Apneyy. Made with <app-icon name="heart" class="text-brand" /><span class="sr-only">love</span> for our community.</p>
          <p>Listings come from business owners and public sources.</p>
        </div>
        <p class="apneyy-container pb-6 text-xs text-white/50">Business data includes Foursquare OS Places, © Foursquare Labs, Inc., Apache License 2.0. <a routerLink="/data-sources" class="underline hover:text-white">Data Sources</a></p>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  readonly coverage = COVERAGE;
  readonly cats = inject(CategoryService);
  readonly features = inject(FeaturesService).flags;
  private readonly tour = inject(TourService);
  readonly tourEnabled = this.tour.enabled;
  private readonly router = inject(Router);
  readonly businessUrl = environment.businessPortalUrl;
  readonly email = environment.supportEmail;
  readonly year = new Date().getFullYear();

  replayTour(): void {
    const onSearch = this.router.url.startsWith('/search');
    if (!onSearch && this.router.url.split('?')[0] !== '/') {
      void this.router.navigateByUrl('/').then(() => setTimeout(() => this.tour.start(HOME_TOUR), 500));
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => this.tour.start(onSearch ? SEARCH_TOUR : HOME_TOUR), 400);
  }
}
