import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError } from '../../core/api/api.service';
import { AvatarService } from '../../core/member/avatar.service';
import { WORK_FIELDS } from '../../core/models/member.model';
import { looksLikePhone } from '../../core/util/phone.util';
import { PhoneFormatDirective } from '../../shared/phone-format.directive';
import { SavedService } from '../../core/member/saved.service';
import { SeoService } from '../../core/seo/seo.service';
import { ToastService } from '../../core/ui/toast.service';
import { SavedListComponent } from './saved-list.component';

/** YYYY-MM-DD, this many years ago. */
const yearsAgo = (n: number) => {
  const now = new Date();
  return `${now.getFullYear() - n}${now.toISOString().slice(4, 10)}`;
};

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule, RouterLink, SavedListComponent, PhoneFormatDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="apneyy-container max-w-5xl py-12">
      <div class="flex items-center gap-4">
        @if (auth.member()?.photoURL; as src) {
          <img [src]="src" alt="" class="h-16 w-16 rounded-full object-cover" />
        } @else {
          <span class="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand to-saffron text-2xl font-bold text-white">{{ (name() || 'A')[0].toUpperCase() }}</span>
        }
        <div>
          <p class="apneyy-eyebrow">My profile</p>
          <h1 class="font-display text-3xl font-bold">Hi, {{ auth.firstName() }}</h1>
        </div>
      </div>

      @if (auth.user() && !auth.user()!.emailVerified && auth.user()!.email) {
        <p class="mt-6 rounded-2xl bg-saffron-light px-4 py-3 text-sm text-saffron-ink">Your email {{ auth.user()!.email }} isn’t confirmed yet. If you got a confirmation link from us, open it to finish.</p>
      }

      <section id="saved" class="mt-10 scroll-mt-24">
        <div class="flex items-end justify-between gap-3">
          <h2 class="font-display text-2xl font-bold">Saved businesses @if (saved.count()) { <span class="text-ink-3">({{ saved.count() }})</span> }</h2>
          <a routerLink="/search" class="text-sm font-semibold text-brand hover:underline">Explore more</a>
        </div>
        <div class="mt-4"><app-saved-list /></div>
      </section>

      <form class="apneyy-card mt-10 max-w-2xl space-y-4 p-6" (submit)="save($event)" novalidate>
        <div>
          <h2 class="font-display text-xl font-bold">Profile</h2>
          <p class="mt-1 text-sm text-ink-3">Fields marked <span class="text-brand" aria-hidden="true">*</span> are required. Only your display name is shown to others.</p>
        </div>
        <div>
          <span class="apneyy-label">Profile photo</span>
          <div class="flex items-center gap-4">
            @if (photo()) {
              <img [src]="photo()" alt="Your profile photo" class="h-20 w-20 rounded-full object-cover ring-1 ring-line" />
            } @else {
              <span class="grid h-20 w-20 place-items-center rounded-full border-2 border-dashed border-line text-xs text-ink-3">No photo</span>
            }
            <label class="apneyy-btn-outline cursor-pointer" [class.opacity-60]="uploading()">
              {{ uploading() ? 'Uploading…' : photo() ? 'Change photo' : 'Add a photo' }}
              <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" (change)="onPhoto($any($event.target))" [disabled]="uploading()" />
            </label>
            @if (photo() && !uploading()) { <button type="button" class="text-sm font-semibold text-brand" (click)="photo.set('')">Remove</button> }
          </div>
        </div>
        <label class="block">
          <span class="apneyy-label">Display name <span class="text-brand" aria-hidden="true">*</span></span>
          <input class="apneyy-input" [(ngModel)]="name" name="name" maxlength="80" autocomplete="name" required />
          <span class="mt-1 block text-xs text-ink-3">Shown on your reviews.</span>
        </label>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block">
            <span class="apneyy-label">Phone <span class="text-brand" aria-hidden="true">*</span></span>
            <input class="apneyy-input" type="tel" appPhoneFormat [(ngModel)]="phone" name="phone" maxlength="40" autocomplete="tel" placeholder="(732) 555-0187" required (blur)="left.set(left() + ' phone')" />
            @if (left().includes('phone') && phone() && !phoneOk()) { <span class="apneyy-error block">Enter a 10-digit phone number, or one that starts with + and the country code.</span> }
          </label>
          <label class="block">
            <span class="apneyy-label">ZIP code <span class="text-brand" aria-hidden="true">*</span></span>
            <input class="apneyy-input" [(ngModel)]="zip" name="zip" maxlength="10" autocomplete="postal-code" placeholder="08820" required (blur)="left.set(left() + ' zip')" />
            @if (left().includes('zip') && zip() && !zipOk()) { <span class="apneyy-error block">Enter a 5-digit ZIP code.</span> }
          </label>
          <label class="block">
            <span class="apneyy-label">Date of birth (optional)</span>
            <input class="apneyy-input" type="date" [(ngModel)]="birthDate" name="birthDate" autocomplete="bday" [min]="oldest" [max]="youngest" />
            @if (!birthDateOk()) { <span class="apneyy-error block">Enter a real date. You need to be 13 or older.</span> }
          </label>
          <label class="block">
            <span class="apneyy-label">Home city (optional)</span>
            <input class="apneyy-input" [(ngModel)]="homeCity" name="homeCity" maxlength="80" placeholder="e.g. Edison, NJ" />
          </label>
          <label class="block">
            <span class="apneyy-label">Field of work (optional)</span>
            <select class="apneyy-select" [(ngModel)]="workField" name="workField">
              <option value="">Choose…</option>
              @for (w of workFields; track w.id) { <option [value]="w.id">{{ w.label }}</option> }
            </select>
          </label>
          @if (workField() === 'other') {
            <label class="block">
              <span class="apneyy-label">Please specify <span class="text-brand" aria-hidden="true">*</span></span>
              <input class="apneyy-input" [(ngModel)]="workOther" name="workOther" maxlength="80" required />
            </label>
          }
        </div>
        <div class="flex flex-wrap items-center justify-end gap-3">
          @if (!complete()) { <p class="text-xs text-ink-3" role="status">Fill in the fields marked * to save.</p> }
          <button type="submit" class="apneyy-btn-primary" [disabled]="busy() || uploading() || !complete()">{{ busy() ? 'Saving…' : 'Save changes' }}</button>
        </div>
      </form>

      <div class="mt-8 flex max-w-2xl justify-between">
        <a routerLink="/forgot-password" [queryParams]="{ email: auth.user()?.email }" class="apneyy-btn-ghost">Change password</a>
        <button type="button" class="apneyy-btn-ghost text-brand" (click)="signOut()">Sign out</button>
      </div>
    </div>
  `,
})
export class ProfileComponent {
  readonly auth = inject(AuthService);
  readonly saved = inject(SavedService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly avatars = inject(AvatarService);
  readonly workFields = WORK_FIELDS;
  readonly oldest = yearsAgo(120);
  readonly youngest = yearsAgo(13);

  readonly name = signal('');
  readonly homeCity = signal('');
  readonly phone = signal('');
  readonly zip = signal('');
  readonly birthDate = signal('');
  readonly workField = signal('');
  readonly workOther = signal('');
  readonly photo = signal('');
  readonly busy = signal(false);
  readonly uploading = signal(false);
  /** Fields the shopper has been in, so a half-typed number isn't called wrong yet. */
  readonly left = signal('');

  readonly phoneOk = computed(() => looksLikePhone(this.phone()));
  readonly zipOk = computed(() => /^(\d{5}(-\d{4})?|[a-z]\d[a-z] ?\d[a-z]\d)$/i.test(this.zip().trim()));
  readonly birthDateOk = computed(() => !this.birthDate() || (this.birthDate() >= this.oldest && this.birthDate() <= this.youngest));
  /** Every starred field is filled in, and nothing optional is wrong. */
  readonly complete = computed(
    () => !!this.name().trim() && this.phoneOk() && this.zipOk() && this.birthDateOk() && (this.workField() !== 'other' || !!this.workOther().trim())
  );
  /** The profile is filled in once per person. Saving a place mustn't undo what they are typing. */
  private filledFor = '';

  constructor() {
    inject(SeoService).set({ title: 'My profile', description: 'Your Apneyy profile and saved businesses.', path: '/profile', noindex: true });
    effect(() => {
      const m = this.auth.member();
      if (!m || m.email === this.filledFor) return;
      untracked(() => {
        this.filledFor = m.email;
        this.name.set(m.displayName);
        this.homeCity.set(m.homeCity);
        this.phone.set(m.phone ?? '');
        this.zip.set(m.postalCode ?? '');
        this.birthDate.set(m.birthDate ?? '');
        this.workField.set(m.workField ?? '');
        this.workOther.set(m.workOther ?? '');
        this.photo.set(m.photoURL ?? '');
      });
    });
  }

  async save(e: Event): Promise<void> {
    e.preventDefault();
    if (this.busy() || this.uploading() || !this.complete()) return;
    this.busy.set(true);
    try {
      await this.auth.updateMember({
        displayName: this.name().trim(),
        homeCity: this.homeCity().trim(),
        phone: this.phone().trim(),
        postalCode: this.zip().trim(),
        birthDate: this.birthDate(),
        workField: this.workField(),
        workOther: this.workField() === 'other' ? this.workOther().trim() : '',
        photoURL: this.photo(),
      });
      this.toast.show('Profile saved', 'success');
    } catch (err) {
      this.toast.show(err instanceof ApiError ? err.message : 'Couldn’t save. Please try again.', 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async onPhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploading.set(true);
    try {
      this.photo.set(await this.avatars.upload(file));
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Couldn’t upload that photo.', 'error');
    } finally {
      this.uploading.set(false);
    }
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    void this.router.navigateByUrl('/');
  }
}
