import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { DatePipe, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ReviewService } from '../../core/member/review.service';
import { Review } from '../../core/models/member.model';
import { ToastService } from '../../core/ui/toast.service';
import { PAGE_SIZE, pageCount, pageOf } from '../../core/util/pages.util';
import { PagerComponent } from '../../shared/pager.component';
import { StarsComponent } from '../../shared/stars.component';
import { IconComponent } from '../../shared/icon.component';

/** Fragment of a business page's address that opens the review form (also in rating.component.ts). */
const WRITE = 'write-review';
/** The most the API sends at a time. */
const MOST = 50;

/** Reviews load only when this section scrolls into view, so most visits cost no reads. */
@Component({
  selector: 'app-reviews',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, StarsComponent, IconComponent, PagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section aria-labelledby="reviews-h" class="scroll-mt-24" id="reviews">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="reviews-h" class="font-display text-2xl font-bold">Apneyy reviews</h2>
          @if (summary(); as s) {
            @if (s.count) {
              <p class="mt-1 flex items-center gap-2 text-sm text-ink-2">
                <span class="font-semibold text-ink">Apneyy rating</span> <app-stars [value]="s.average" [size]="18" /> <strong class="text-ink">{{ s.average.toFixed(1) }}</strong> · {{ s.count }} {{ s.count === 1 ? 'review' : 'reviews' }}
              </p>
            }
          }
        </div>
        @if (!writing()) {
          @if (auth.signedIn()) {
            <button type="button" class="apneyy-btn-outline" (click)="startWriting()">{{ mine() ? 'Edit your review' : 'Write a review' }}</button>
          } @else {
            <a routerLink="/login" [queryParams]="{ next: returnUrl() + '#reviews' }" class="apneyy-btn-outline"><app-icon name="pen-line" /> Sign in to review</a>
          }
        }
      </div>

      @if (writing()) {
        <form class="mt-5 animate-fade-up rounded-3xl border border-line bg-white p-5" (submit)="save($event)">
          <p class="apneyy-label">Your rating</p>
          <app-stars [editable]="true" [(value)]="draftRating" [size]="30" />
          <label class="mt-4 block">
            <span class="apneyy-label">Your experience</span>
            <textarea [(ngModel)]="draftText" name="text" rows="4" maxlength="1000" class="apneyy-input" placeholder="What did you love? What should others know?"></textarea>
            <span class="mt-1 block text-right text-xs text-ink-4">{{ draftText.length }}/1000</span>
          </label>
          <div class="mt-2 flex justify-end gap-2">
            <button type="button" class="apneyy-btn-outline" (click)="writing.set(false)">Cancel</button>
            <button type="submit" class="apneyy-btn-primary" [disabled]="!draftRating() || busy()">{{ busy() ? 'Posting…' : 'Post review' }}</button>
          </div>
        </form>
      }

      <div id="review-list" tabindex="-1" class="mt-5 scroll-mt-24 space-y-3 transition-opacity focus:outline-none" [class.opacity-50]="turning()" [attr.aria-busy]="turning()">
        @if (state() === 'loading') {
          @for (i of [1, 2]; track i) {
            <div class="space-y-2 rounded-2xl border border-line bg-white p-5"><div class="skeleton h-4 w-32"></div><div class="skeleton h-4 w-full"></div><div class="skeleton h-4 w-2/3"></div></div>
          }
        } @else if (!items().length && state() === 'ready') {
          <div class="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
            <span class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-light text-3xl text-brand"><app-icon name="star" /></span>
            <p class="mt-3"><span class="apneyy-no-rating"><app-icon name="star" [stroke]="2.5" /> No rating yet</span></p>
            <button type="button" class="apneyy-first-review mt-2" (click)="write()"><app-icon name="pen-line" /> Be the first one to review</button>
          </div>
        } @else if (state() === 'error') {
          <div class="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
            <p class="text-sm text-ink-3">We couldn’t load the reviews. Check your connection and try again.</p>
            <button type="button" class="apneyy-btn-outline mt-4" (click)="load()">Try again</button>
          </div>
        }
        @for (r of rows(); track r.id) {
          <article class="animate-fade-up rounded-2xl border border-line bg-white p-5">
            <div class="flex items-center gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-saffron-light to-brand-light font-bold text-brand">{{ r.displayName[0] || 'A' }}</span>
              <div>
                <p class="font-semibold text-ink">{{ r.displayName }}</p>
                <p class="flex items-center gap-2 text-xs text-ink-3"><app-stars [value]="r.rating" [size]="13" /> {{ r.createdAt | date: 'MMM d, y' }}</p>
              </div>
            </div>
            @if (r.text) { <p class="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-2">{{ r.text }}</p> }
          </article>
        }
      </div>
      <app-pager [page]="page()" [pages]="pages()" for="review-list" (go)="go($event)" />
    </section>
  `,
})
export class ReviewsComponent {
  readonly businessId = input.required<string>();
  readonly returnUrl = input('/');

  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly svc = inject(ReviewService);
  private readonly toast = inject(ToastService);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  /** The newest reviews, as far as they are loaded. */
  readonly items = signal<Review[]>([]);
  private readonly cursor = signal<string | null>(null);
  readonly page = signal(1);
  readonly pages = computed(() => pageCount(this.cursor() ? Math.max(this.summary()?.count ?? 0, this.items().length) : this.items().length));
  readonly rows = computed(() => pageOf(this.items(), this.page()));
  readonly turning = signal(false);
  readonly summary = signal<{ count: number; average: number } | null>(null);
  readonly mine = signal<Review | null>(null);
  readonly writing = signal(false);
  readonly busy = signal(false);
  readonly draftRating = signal(0);
  draftText = '';

  constructor() {
    afterNextRender(() => {
      // "Be the first one to review" on a card, or coming back from signing in to write one.
      if (this.route.snapshot.fragment === WRITE) {
        // Taken out of the address, so Back and reload don't open the form again.
        this.location.replaceState(this.returnUrl());
        void this.write();
      }
      const io = new IntersectionObserver(
        es => {
          if (es.some(e => e.isIntersecting)) {
            io.disconnect();
            void this.load();
          }
        },
        { rootMargin: '300px' }
      );
      io.observe(this.host.nativeElement);
    });
  }

  async load(): Promise<void> {
    this.state.set('loading');
    try {
      const [summary, page] = await Promise.all([this.svc.summary(this.businessId()), this.svc.page(this.businessId(), null, PAGE_SIZE)]);
      this.summary.set(summary);
      this.items.set(page.items);
      this.cursor.set(page.cursor);
      this.state.set('ready');
    } catch (e) {
      console.warn('Reviews not loaded', e);
      this.state.set('error');
      return;
    }
    await this.auth.start();
    if (this.auth.signedIn()) this.mine.set(await this.svc.mine(this.businessId()).catch(() => null));
  }

  /** Reviews can only be read in order, so a page further down loads the ones before it too. */
  async go(n: number): Promise<void> {
    if (this.turning()) return;
    this.turning.set(true);
    try {
      while (this.cursor() && this.items().length < n * PAGE_SIZE) {
        const next = await this.svc.page(this.businessId(), this.cursor(), Math.min(MOST, n * PAGE_SIZE - this.items().length));
        // Their own review moves to the top when they save it, so it can come again here.
        const seen = new Set(this.items().map(r => r.id));
        this.items.update(list => [...list, ...next.items.filter(r => !seen.has(r.id))]);
        this.cursor.set(next.cursor);
      }
      this.page.set(Math.min(n, this.pages()));
    } catch {
      this.toast.show('We couldn’t load more reviews. Please try again.', 'error');
    } finally {
      this.turning.set(false);
    }
  }

  /** Opens the review form, or the sign-in page first. */
  async write(): Promise<void> {
    await this.auth.start();
    if (!this.auth.signedIn()) {
      void this.router.navigate(['/login'], { queryParams: { next: this.returnUrl() + '#' + WRITE } });
      return;
    }
    this.startWriting();
    this.host.nativeElement.querySelector('#reviews')?.scrollIntoView();
  }

  startWriting(): void {
    const m = this.mine();
    this.draftRating.set(m?.rating ?? 0);
    this.draftText = m?.text ?? '';
    this.writing.set(true);
  }

  async save(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.draftRating()) return;
    this.busy.set(true);
    try {
      const saved = await this.svc.save(this.businessId(), this.draftRating(), this.draftText);
      const isNew = !this.mine();
      this.mine.set(saved);
      this.items.update(list => [saved, ...list.filter(r => r.id !== saved.id)]);
      if (isNew) this.summary.update(s => (s ? { count: s.count + 1, average: (s.average * s.count + saved.rating) / (s.count + 1) } : { count: 1, average: saved.rating }));
      this.page.set(1);
      this.writing.set(false);
      this.toast.show('Thanks for your review!', 'success');
    } catch {
      this.toast.show('Couldn’t post your review. Please try again.', 'error');
    } finally {
      this.busy.set(false);
    }
  }
}
