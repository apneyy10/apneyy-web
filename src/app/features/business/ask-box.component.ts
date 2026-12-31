import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { DirectoryEntry } from '../../core/models/directory.model';
import { IconComponent } from '../../shared/icon.component';
import { AskedBusiness, EnquiryDialogComponent, INSURANCE_TYPES, Need } from './enquiry-dialog.component';
import { AskForm } from '../../core/util/quotes.util';

/** One form goes to this many businesses at most. The API takes 10 an hour from one address. */
const MOST = 3;

/**
 * Asks the first few listings of a page at once. The card has the first question of the form; the button opens the rest,
 * where the shopper sees who it goes to.
 */
@Component({
  selector: 'app-ask-box',
  standalone: true,
  imports: [IconComponent, EnquiryDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section #card class="apneyy-card p-5" aria-labelledby="ask-h">
      <h2 id="ask-h" class="font-display text-xl font-bold">{{ quote() ? 'Get a free quote' : 'Send an enquiry' }}</h2>
      <p class="mt-1 text-sm text-ink-3">{{ to().length > 1 ? 'One form for ' + to().length + ' ' + what() + '.' : 'It goes to ' + to()[0].name + '.' }}</p>
      @if (form() === 'insurance') {
        <fieldset class="mt-4">
          <legend class="apneyy-label">What do you need?</legend>
          <div class="flex flex-wrap gap-1.5">
            @for (t of types; track t) {
              <button type="button" class="apneyy-chip !px-3 !py-1.5" [attr.aria-pressed]="picked().includes(t)" (click)="toggle(t)">{{ t }}</button>
            }
          </div>
        </fieldset>
      } @else {
        <label class="mt-4 block"><span class="apneyy-label">What do you need?</span>
          <textarea #message class="apneyy-input block" rows="3" maxlength="1000"></textarea>
        </label>
      }
      <button type="button" class="apneyy-btn-primary mt-4 h-12 w-full" (click)="open()"><app-icon [name]="quote() ? 'file-text' : 'message-square-text'" /> {{ quote() ? 'Get Quote' : 'Send Enquiry' }}</button>
      <p class="mt-3 text-xs leading-relaxed text-ink-3">Free. Our team passes it on to them, and they can call, text or email you.</p>
    </section>

    @if (quote() && ahead()) {
      <div class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 p-3 backdrop-blur lg:hidden">
        <button type="button" class="apneyy-btn-primary h-11 w-full" (click)="open()"><app-icon name="file-text" /> Get a free quote</button>
      </div>
    }
    @if (asking(); as a) {
      <app-enquiry-dialog [form]="form()" [businesses]="a.to" [need]="a.need" (closed)="asking.set(null)" />
    }
  `,
})
export class AskBoxComponent {
  readonly form = input.required<AskForm>();
  /** Who these listings are, for example "insurance agents in Fresno". */
  readonly what = input.required<string>();
  /** In the order they are shown. */
  readonly listings = input.required<DirectoryEntry[]>();

  readonly types = INSURANCE_TYPES;
  readonly quote = computed(() => this.form() !== 'enquiry');
  readonly picked = signal<string[]>([]);
  /** Ones with a phone number first: our team can reach those. */
  readonly to = computed<AskedBusiness[]>(() =>
    [...this.listings()].sort((a, b) => Number(!a.phone) - Number(!b.phone)).slice(0, MOST).map(({ id, name }) => ({ id, name }))
  );
  /** The form as it was opened. The list can change behind it. */
  readonly asking = signal<{ to: AskedBusiness[]; need: Need } | null>(null);
  /** Small screens have the card far down, after the listings, so until it comes up there is a button for it. */
  readonly ahead = signal(true);

  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  private readonly message = viewChild<ElementRef<HTMLTextAreaElement>>('message');

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      // The margin makes everything above the screen count as seen too.
      const observer = new IntersectionObserver(changes => this.ahead.set(!changes[changes.length - 1].isIntersecting), { rootMargin: '100000px 0px 0px' });
      observer.observe(this.card().nativeElement);
      destroyed.onDestroy(() => observer.disconnect());
    });
  }

  toggle(type: string): void {
    this.picked.update(list => (list.includes(type) ? list.filter(t => t !== type) : [...list, type]));
  }

  open(): void {
    this.asking.set({ to: this.to(), need: { types: this.picked(), message: this.message()?.nativeElement.value ?? '' } });
  }
}
