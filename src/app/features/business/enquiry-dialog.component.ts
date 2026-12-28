import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError, ApiService } from '../../core/api/api.service';
import { AuthService } from '../../core/auth/auth.service';
import { IconComponent } from '../../shared/icon.component';

export type EnquiryKind = 'quote' | 'enquiry';
type Field = 'name' | 'phone' | 'age' | 'email' | 'types' | 'coverage' | 'message';

/** The API keeps what was picked as text, so these two lists can change without an API update. */
const INSURANCE_TYPES = ['Auto', 'Home', 'Renters', 'Life', 'Health', 'Business', 'Commercial truck', 'Travel or visitor', 'Other'];
const COVERAGE = ['$100,000', '$250,000', '$500,000', '$1 million', '$2 million or more', 'Not sure yet'];

const PHONE_HELP = 'Enter a 10-digit phone number, or one that starts with + and the country code.';

/** Only a first check. The API knows which numbers really exist. */
function looksLikePhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return raw.trim().startsWith('+') ? digits.length >= 8 && digits.length <= 15 : digits.length === 10 || (digits.length === 11 && digits[0] === '1');
}

/** "Get Quote" for insurance, "Send Enquiry" for everyone else. Our team sees it in the support portal and passes it on. */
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
            <h2 id="enquiry-h" tabindex="-1" class="mt-4 font-display text-2xl font-bold outline-none">Thank you! We got your {{ kind() === 'quote' ? 'request' : 'message' }}.</h2>
            <p class="mx-auto mt-2 max-w-sm text-sm text-ink-2">Our team passes it on to {{ businessName() }}. They can then call, text or email you.</p>
            <button type="button" class="apneyy-btn-primary mt-6 w-full sm:w-auto" (click)="close()">Done</button>
          </div>
        } @else {
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 id="enquiry-h" class="font-display text-2xl font-bold">{{ title() }}</h2>
              <p class="mt-1 text-sm text-ink-3">
                @if (kind() === 'quote') { Tell {{ businessName() }} what you need, so they can get back to you with a price. }
                @else { Ask {{ businessName() }} about prices, timings or anything else. }
              </p>
            </div>
            <button type="button" class="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl text-ink-3 hover:bg-sunk" aria-label="Close" (click)="close()"><app-icon name="x" /></button>
          </div>

          <form class="mt-5 space-y-4" (submit)="send($event)" novalidate>
            <label class="block"><span class="apneyy-label">Name</span>
              <input class="apneyy-input" name="name" [(ngModel)]="name" maxlength="100" autocomplete="name" [attr.aria-invalid]="errors().name ? true : null" />
              @if (errors().name; as e) { <span class="apneyy-error block">{{ e }}</span> }
            </label>
            <div class="grid gap-4" [class]="kind() === 'quote' ? 'grid-cols-[1fr_6rem]' : 'sm:grid-cols-2'">
              <label class="block"><span class="apneyy-label">Phone number</span>
                <input class="apneyy-input" type="tel" name="phone" [(ngModel)]="phone" maxlength="40" autocomplete="tel" [attr.aria-invalid]="errors().phone ? true : null" />
                @if (errors().phone; as e) { <span class="apneyy-error block">{{ e }}</span> }
              </label>
              @if (kind() === 'quote') {
                <label class="block"><span class="apneyy-label">Age</span>
                  <input class="apneyy-input" name="age" [(ngModel)]="age" inputmode="numeric" maxlength="3" autocomplete="off" [attr.aria-invalid]="errors().age ? true : null" />
                  @if (errors().age; as e) { <span class="apneyy-error block">{{ e }}</span> }
                </label>
              }
              <label class="block" [class.col-span-2]="kind() === 'quote'"><span class="apneyy-label">Email{{ kind() === 'quote' ? '' : ' (optional)' }}</span>
                <input class="apneyy-input" type="email" name="email" [(ngModel)]="email" maxlength="254" autocomplete="email" [attr.aria-invalid]="errors().email ? true : null" />
                @if (errors().email; as e) { <span class="apneyy-error block">{{ e }}</span> }
              </label>
            </div>

            @if (kind() === 'quote') {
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
                <label class="block"><span class="apneyy-label">Coverage required for life insurance</span>
                  <select class="apneyy-select" name="coverage" [(ngModel)]="coverage" [attr.aria-invalid]="errors().coverage ? true : null">
                    <option value="">Choose an amount</option>
                    @for (c of amounts; track c) { <option [value]="c">{{ c }}</option> }
                  </select>
                  @if (errors().coverage; as e) { <span class="apneyy-error block">{{ e }}</span> }
                </label>
              }
            } @else {
              <label class="block"><span class="apneyy-label">Message</span>
                <textarea class="apneyy-input" name="message" [(ngModel)]="message" rows="4" maxlength="1000" placeholder="What would you like to know?" [attr.aria-invalid]="errors().message ? true : null"></textarea>
                @if (errors().message; as e) { <span class="apneyy-error block">{{ e }}</span> }
              </label>
            }

            @if (failed()) { <p role="alert" class="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{{ failed() }}</p> }
            <button type="submit" class="apneyy-btn-primary !mt-6 h-12 w-full" [disabled]="busy()">{{ busy() ? 'Sending…' : title() }}</button>
            <p class="text-xs leading-relaxed text-ink-3">
              Apneyy passes these details on to {{ businessName() }}, so they can call, text or email you about this. See our
              <a routerLink="/privacy" target="_blank" class="font-semibold text-brand underline">Privacy Policy</a>.
            </p>
          </form>
        }
      </div>
    </dialog>
  `,
})
export class EnquiryDialogComponent {
  readonly kind = input.required<EnquiryKind>();
  readonly businessId = input.required<string>();
  readonly businessName = input.required<string>();
  readonly closed = output<void>();

  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  readonly allTypes = INSURANCE_TYPES;
  readonly amounts = COVERAGE;
  readonly title = computed(() => (this.kind() === 'quote' ? 'Get Quote' : 'Send Enquiry'));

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
  readonly done = signal(false);
  private readonly tried = signal(false);
  /** A number the API didn't accept. */
  private readonly refused = signal('');

  private readonly problems = computed(() => {
    const quote = this.kind() === 'quote';
    const age = /^\d+$/.test(this.age().trim()) ? Number(this.age()) : 0;
    const p: Partial<Record<Field, string>> = {};
    if (!this.name().trim()) p.name = 'Enter your name.';
    if (!looksLikePhone(this.phone()) || this.phone() === this.refused()) p.phone = PHONE_HELP;
    if ((quote || this.email().trim()) && !/^\S+@\S+\.\S+$/.test(this.email().trim())) p.email = 'Enter a valid email address.';
    if (quote) {
      if (!age || age > 120) p.age = 'Enter your age.';
      else if (age < 18) p.age = 'You need to be 18 or older.';
      if (!this.types().length) p.types = 'Choose at least one.';
      if (this.life() && !this.coverage()) p.coverage = 'Choose an amount.';
    } else if (!this.message().trim()) p.message = 'Write your message.';
    return p;
  });
  /** Shown from the first try on. Each one goes away as soon as its field is right. */
  readonly errors = computed(() => (this.tried() ? this.problems() : {}) as Partial<Record<Field, string>>);

  constructor() {
    // The browser keeps the keyboard inside, closes it on Escape and goes back to the button afterwards.
    afterNextRender(() => this.box().nativeElement.showModal());
  }

  close(): void {
    this.box().nativeElement.close();
  }

  /** A tap beside the form closes it only while nothing would be lost. */
  outside(e: Event): void {
    if (e.target === this.box().nativeElement && (this.done() || !(this.phone() || this.age() || this.types().length || this.message()))) this.close();
  }

  toggle(type: string): void {
    this.types.update(list => (list.includes(type) ? list.filter(t => t !== type) : [...list, type]));
  }

  async send(e: Event): Promise<void> {
    e.preventDefault();
    if (this.busy()) return;
    this.tried.set(true);
    this.failed.set('');
    if (Object.keys(this.problems()).length) return this.focus('[aria-invalid], [data-invalid] button');
    this.busy.set(true);
    const contact = { businessId: this.businessId(), kind: this.kind(), name: this.name(), phone: this.phone(), email: this.email() };
    const details = this.kind() === 'quote'
      ? { age: Number(this.age()), insuranceTypes: this.allTypes.filter(t => this.types().includes(t)), ...(this.life() ? { coverage: this.coverage() } : {}) }
      : { message: this.message() };
    try {
      await this.api.post('/public/enquiries', { ...contact, ...details });
      this.done.set(true);
      this.focus('h2');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_phone') {
        this.refused.set(this.phone());
        this.focus('[aria-invalid]');
      } else this.failed.set(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  /** After Angular has drawn the change. */
  private focus(selector: string): void {
    setTimeout(() => this.box().nativeElement.querySelector<HTMLElement>(selector)?.focus());
  }
}
