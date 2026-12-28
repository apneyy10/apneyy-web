import { Injector, Signal, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { pageParam } from './pages.util';

/**
 * False until the prerendered list has been taken over in the browser. Until then a list must have the rows and the
 * order it was built with: other rows would end up in the wrong places on screen. `loaded` says the list is there.
 */
export function hydrated(loaded: () => boolean): Signal<boolean> {
  const done = signal(inject(Router).navigated);
  if (!done()) {
    const injector = inject(Injector);
    const wait = effect(() => {
      if (!loaded()) return;
      wait.destroy();
      afterNextRender(() => done.set(true), { injector });
    });
  }
  return done.asReadonly();
}

/** The page number in the address (`?page=3`). Prerendered pages hold page 1, so it is 1 until `ready`. */
export function askedPage(ready: Signal<boolean>): Signal<number> {
  const asked = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map(p => pageParam(p.get('page')))), { requireSync: true });
  return computed(() => (ready() ? asked() : 1));
}
