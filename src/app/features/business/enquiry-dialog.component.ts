import { ChangeDetectionStrategy, Component, ElementRef, OnInit, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, ApiService } from '../../core/api/api.service';
import { AuthService } from '../../core/auth/auth.service';
import { andList } from '../../core/util/text.util';
import { AskForm } from '../../core/util/quotes.util';
import { IconComponent } from '../../shared/icon.component';

type Field = 'to' | 'name' | 'phone' | 'age' | 'email' | 'types' | 'coverage' | 'message';

export interface AskedBusiness {
  id: string;
  name: string;
}

export interface Need {
  types: string[];
  message: string;
}

/** The API keeps what was picked as text, so these two lists can change without an API update. */
export const INSURANCE_TYPES = ['Auto', 'Home', 'Renters', 'Life', 'Health', 'Business', 'Commercial truck', 'Travel or visitor', 'Other'];
const COVERAGE = ['$500K', '$750K', '$1M'];

const PHONE_HELP = 'Enter a 10-digit phone number, or one that starts with + and the country code.';

/** Only a first check. The API knows which numbers really exist. */
function looksLikePhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return raw.trim().startsWith('+') ? digits.length >= 8 && digits.length <= 15 : digits.length === 10 || (digits.length === 11 && digits[0] === '1');
}

/**
 * "Get Quote" for work that is priced per job, "Send Enquiry" for everyone else; see askFormFor().
 * Our team sees it in the support portal and passes it on.
 * One form can go to several businesses; each gets an enquiry of its own.
 */
@Component({
  selector: 'app-enquiry-dialog',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #box (close)="closed.emit()" (click)="outside($event)" aria-labelledby="enquiry-h"
      class="m-0 mt-auto max-h-[92dvh] w-full max-w-none animate-slide-up overflow-y-auto overscroll-contain rounded-t-3xl bg-white text-ink shadow-2xl backdrop:bg-ink/50 sm:m-auto sm:max-w-lg sm:animate-scale-in sm:rounded-3xl">
      <div class="p-5 sm:p-6">
        @if (done()) {
          <div class="py-2 text-center">
            <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-2xl text-emerald-700"><app-icon name="badge-check" /></span>
            <h2 id="enquiry-h" tabindex="-1" class="mt-4 font-display text-2xl font-bold outline-none">Thank you! We got your {{ quote() ? 'request' : 'message' }}.</h2>
            <p class="mx-auto mt-2 max-w-sm text-sm text-ink-2">Our team passes it on to {{ names(sent()) }}. They can then call, text or email you.</p>
            @if (missed().length) {
              <p role="alert" class="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">It did not go through for {{ names(missed()) }}. {{ failed() }}</p>
            }
            <div class="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              @if (missed().length) { <button type="button" class="apneyy-btn-outline" [disabled]="busy()" (click)="deliver(missed())">{{ busy() ? 'Sending…' : 'Try again' }}</button> }
              <button type="button" class="apneyy-btn-primary" (click)="close()">Done</button>
            </div>
          </div>
        } @else {
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 id="enquiry-h" class="font-display text-2xl font-bold">{{ title() }}</h2>
              <p class="mt-1 text-sm text-ink-3">
                @if (several()) { Fill it in once. It goes to everyone you tick. }
                @else if (quote()) { Tell {{ names(businesses()) }} what you need, so they can get back to you with a price. }
                @else { Ask {{ names(businesses()) }} about prices, timings or anything else. }
              </p>
            </div>
            <button type="button" class="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl text-ink-3 hover:bg-sunk" aria-label="Close" (click)="close()"><app-icon name="x" /></button>
          </div>

          <form class="mt-5 space-y-4" (submit)="send($event)" novalidate>
            @if (several()) {
              <fieldset>
                <legend class="apneyy-label">Send to</legend>
                <div class="divide-y divide-line rounded-xl border border-line">
                  @for (b of businesses(); track b.id) {
                    <label class="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-[15px]">
                      <input type="checkbox" class="h-5 w-5 shrink-0 accent-brand" [name]="'to-' + b.id" [checked]="to().includes(b)" (change)="tick(b)" [attr.aria-invalid]="errors().to ? true : null" />
                      <span class="min-w-0 break-words">{{ b.name }}</span>
                    </label>
                  }
                </div>
                @if (errors().to; as e) { <p class="apneyy-error">{{ e }}</p> }
              </fieldset>
            }
            <label class="block"><span class="apneyy-label">Name</span>
              <input class="apneyy-input" name="name" [(ngModel)]="name" maxlength="100" autocomplete="name" [attr.aria-invalid]="errors().name ? true : null" />
              @if (errors().name; as e) { <span class="apneyy-error block">{{ e }}</span> }
            </label>
            <div class="grid gap-4" [class]="insurance() ? 'grid-cols-[1fr_6rem]' : 'sm:grid-cols-2'">
              <label class="block"><span class="apneyy-label">Phone number</span>
                <input class="apneyy-input" type="tel" name="phone" [(ngModel)]="phone" maxlength="40" autocomplete="tel" [attr.aria-invalid]="errors().phone ? true : null" />
                @if (errors().phone; as e) { <span class="apneyy-error block">{{ e }}</span> }
              </label>
              @if (insurance()) {
                <label class="block"><span class="apneyy-label">Age</span>
                  <input class="apneyy-input" name="age" [(ngModel)]="age" inputmode="numeric" maxlength="3" autocomplete="off" [attr.aria-invalid]="errors().age ? true : null" />
                  @if (errors().age; as e) { <span class="apneyy-error block">{{ e }}</span> }
                </label>
              }
              <label class="block" [class.col-span-2]="insurance()"><span class="apneyy-label">Email{{ insurance() ? '' : ' (optional)' }}</span>
                <input class="apneyy-input" type="email" name="email" [(ngModel)]="email" maxlength="254" autocomplete="email" [attr.aria-invalid]="errors().email ? true : null" />
                @if (errors().email; as e) { <span class="apneyy-error block">{{ e }}</span> }
              </label>
            </div>

            @if (insurance()) {
              <fieldset>
                <legend class="apneyy-label">Types of insurance required</legend>
                <div class="flex flex-wrap gap-2" [attr.data-invalid]="errors().types ? '' : null">
                  @for (t of allTypes; track t) {
                    <button type="button" class="apneyy-chip" [attr.aria-pressed]="types().includes(t)" (click)="toggle(t)">{{ t }}</button>
                  }
                </div>
                @if (errors().types; as e) { <p class="apneyy-error">{{ e }}</p> }
              </fieldset>
              @if (life()) {
                <fieldset>
                  <legend class="apneyy-label">Coverage required for life insurance</legend>
                  <div class="flex flex-wrap gap-2" [attr.data-invalid]="errors().coverage ? '' : null">
                    @for (c of amounts; track c) {
                      <button type="button" class="apneyy-chip" [attr.aria-pressed]="coverage() === c" (click)="coverage.set(c)">{{ c }}</button>
                    }
                  </div>
                  @if (errors().coverage; as e) { <p class="apneyy-error">{{ e }}</p> }
                </fieldset>
              }
            } @else {
              <label class="block"><span class="apneyy-label">{{ quote() ? 'What do you need?' : 'Message' }}</span>
                <textarea class="apneyy-input" name="message" [(ngModel)]="message" rows="4" maxlength="1000" [placeholder]="quote() ? 'What, when and where. More details get you a better price.' : 'What would you like to know?'" [attr.aria-invalid]="errors().message ? true : null"></textarea>
                @if (errors().message; as e) { <span class="apneyy-error block">{{ e }}</span> }
              </label>
            }

            @if (failed()) { <p role="alert" class="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{{ failed() }}</p> }
            <button type="submit" class="apneyy-btn-primary !mt-6 h-12 w-full" [disabled]="busy()">{{ busy() ? 'Sending…' : title() }}</button>
            <p class="text-xs leading-relaxed text-ink-3">
              Apneyy passes these details on to {{ names(to()) || 'the businesses you tick' }}, so they can call, text or email you about this. See our
              <a routerLink="/privacy" target="_blank" class="font-semibold text-brand underline">Privacy Policy</a>.
            </p>
            @if (quote()) { <p class="!mt-2 text-xs leading-relaxed text-ink-3">You may be contacted by {{ several() ? 'the businesses you tick' : 'this business' }} and similar businesses in your area.</p> }
          </form>
        }
      </div>
    </dialog>
  `,
})
export class EnquiryDialogComponent implements OnInit {
  readonly form = input.required<AskForm>();
  /** Who it goes to. With more than one, the shopper can leave some out. */
  readonly businesses = input.required<AskedBusiness[]>();
  /** What the shopper already said they need: insurance types, or the start of a message. */
  readonly need = input<Need>({ types: [], message: '' });
  readonly closed = output<void>();

  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  readonly allTypes = INSURANCE_TYPES;
  readonly amounts = COVERAGE;
  readonly insurance = computed(() => this.form() === 'insurance');
  readonly quote = computed(() => this.form() !== 'enquiry');
  readonly title = computed(() => (this.quote() ? 'Get Quote' : 'Send Enquiry'));
  readonly several = computed(() => this.businesses().length > 1);

  readonly to = signal<AskedBusiness[]>([]);
  readonly name = signal(this.auth.member()?.displayName || this.auth.user()?.displayName || '');
  readonly phone = signal('');
  readonly age = signal('');
  readonly email = signal(this.auth.user()?.email ?? '');
  readonly types = signal<string[]>([]);
  readonly coverage = signal('');
  readonly message = signal('');
  readonly life = computed(() => this.types().includes('Life'));

  readonly busy = signal(false);
  readonly failed = signal('');
  /** Who it was saved for, and who it wasn't. */
  readonly sent = signal<AskedBusiness[]>([]);
  readonly missed = signal<AskedBusiness[]>([]);
  readonly done = computed(() => this.sent().length > 0);
  private readonly tried = signal(false);
  /** A number the API didn't accept. */
  private readonly refused = signal('');

  private readonly problems = computed(() => {
    const insurance = this.insurance();
    const age = /^\d+$/.test(this.age().trim()) ? Number(this.age()) : 0;
    const p: Partial<Record<Field, string>> = {};
    if (!this.to().length) p.to = 'Choose at least one.';
    if (!this.name().trim()) p.name = 'Enter your name.';
    if (!looksLikePhone(this.phone()) || this.phone() === this.refused()) p.phone = PHONE_HELP;
    if ((insurance || this.email().trim()) && !/^\S+@\S+\.\S+$/.test(this.email().trim())) p.email = 'Enter a valid email address.';
    if (insurance) {
      if (!age || age > 120) p.age = 'Enter your age.';
      else if (age < 18) p.age = 'You need to be 18 or older.';
      if (!this.types().length) p.types = 'Choose at least one.';
      if (this.life() && !this.coverage()) p.coverage = 'Choose an amount.';
    } else if (!this.message().trim()) p.message = this.quote() ? 'Write what you need.' : 'Write your message.';
    return p;
  });
  /** Shown from the first try on. Each one goes away as soon as its field is right. */
  readonly errors = computed(() => (this.tried() ? this.problems() : {}) as Partial<Record<Field, string>>);

  constructor() {
    // The browser keeps the keyboard inside, closes it on Escape and goes back to the button afterwards.
    afterNextRender(() => this.box().nativeElement.showModal());
  }

  ngOnInit(): void {
    this.to.set(this.businesses());
    this.types.set(this.need().types);
    this.message.set(this.need().message);
  }

  names(list: AskedBusiness[]): string {
    return andList(list.map(b => b.name));
  }

  close(): void {
    this.box().nativeElement.close();
  }

  /** A tap beside the form closes it only while nothing would be lost. */
  outside(e: Event): void {
    const { types, message } = this.need();
    const filledIn = this.phone() || this.age() || this.coverage() || this.types() !== types || this.message() !== message;
    if (e.target === this.box().nativeElement && (this.done() || !filledIn)) this.close();
  }

  tick(b: AskedBusiness): void {
    this.to.update(list => this.businesses().filter(x => (x === b ? !list.includes(x) : list.includes(x))));
  }

  toggle(type: string): void {
    this.types.update(list => (list.includes(type) ? list.filter(t => t !== type) : [...list, type]));
  }

  send(e: Event): void {
    e.preventDefault();
    if (this.busy()) return;
    this.tried.set(true);
    this.failed.set('');
    if (Object.keys(this.problems()).length) this.focus('[aria-invalid], [data-invalid] button');
    else void this.deliver(this.to());
  }

  /** Each business gets a request of its own, one after the other. */
  async deliver(to: AskedBusiness[]): Promise<void> {
    this.busy.set(true);
    this.failed.set('');
    const contact = { kind: this.quote() ? 'quote' : 'enquiry', name: this.name(), phone: this.phone(), email: this.email() };
    const details = this.insurance()
      ? { age: Number(this.age()), insuranceTypes: this.allTypes.filter(t => this.types().includes(t)), ...(this.life() ? { coverage: this.coverage() } : {}) }
      : { message: this.message() };
    const sent: AskedBusiness[] = [];
    const missed: AskedBusiness[] = [];
    let err: ApiError | null = null;
    for (const b of to) {
      // With a wrong phone number or no connection the others would fail too. A business that left Apneyy stops nobody.
      if (err && err.status !== 404) {
        missed.push(b);
        continue;
      }
      try {
        await this.api.post('/public/enquiries', { businessId: b.id, ...contact, ...details });
        sent.push(b);
      } catch (e) {
        err = e instanceof ApiError ? e : new ApiError(0, 'unknown', 'Something went wrong. Please try again.');
        missed.push(b);
      }
    }
    this.busy.set(false);
    this.sent.update(list => [...list, ...sent]);
    this.missed.set(missed);
    if (err?.code === 'invalid_phone') {
      this.refused.set(this.phone());
      this.focus('[aria-invalid]');
      return;
    }
    if (err) this.failed.set(err.message);
    if (this.done()) this.focus('h2');
  }

  /** After Angular has drawn the change. */
  private focus(selector: string): void {
    setTimeout(() => this.box().nativeElement.querySelector<HTMLElement>(selector)?.focus());
  }
}
