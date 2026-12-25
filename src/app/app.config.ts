import { APP_INITIALIZER, ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { ActivatedRouteSnapshot, provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';
import { FeaturesService } from './core/ui/features.service';
import { CategoryService } from './core/data/category.service';

function leafPath(s: ActivatedRouteSnapshot): string {
  let r = s;
  while (r.firstChild) r = r.firstChild;
  return r.pathFromRoot.map(x => x.url.map(u => u.path).join('/')).join('/');
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      // Animate page changes, but not filter/query updates on the same page.
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition, from, to }) => {
          if (leafPath(from) === leafPath(to)) transition.skipTransition();
        },
      })
    ),
    provideHttpClient(withFetch()),
    // A listing's data ships inside its page, so the browser doesn't fetch it again (on a page made on demand that
    // would also ask the API again). Lists stay out: they are big, and the page already shows their first cards.
    provideClientHydration(withHttpTransferCacheOptions({ filter: req => /^\/data\/(b\/|catalog\.json|features\.json)/.test(req.url) })),
    {
      provide: APP_INITIALIZER,
      multi: true,
      useFactory: (cats: CategoryService) => () => cats.load(),
      deps: [CategoryService],
    },
    {
      provide: APP_INITIALIZER,
      multi: true,
      useFactory: (f: FeaturesService) => () => f.load(),
      deps: [FeaturesService],
    },
  ],
};
