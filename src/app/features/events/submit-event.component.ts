import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError } from '../../core/api/api.service';
import { AuthService } from '../../core/auth/auth.service';
import { EventService } from '../../core/events/event.service';
import { EVENT_CATEGORIES, EVENT_LIMITS, EventCategory, geocodeVenue, timezoneForState, zonedToDate } from '../../core/events/event.model';
import { US_STATES } from '../../core/constants/geography.constant';
import { SeoService } from '../../core/seo/seo.service';
import { ToastService } from '../../core/ui/toast.service';
import { PhoneFormatDirective } from '../../shared/phone-format.directive';
import { IconComponent } from '../../shared/icon.component';

/** Anyone can tell us about an event, signed in or not. It goes live only after our team checks it. */
@Component({
  selector: 'app-submit-event',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, PhoneFormatDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="apneyy-container max-w-3xl py-10 sm:py-12">
      <a routerLink="/events" class="text-sm font-semibold text-ink-3 hover:text-brand">← All events</a>
      @if (done()) {
        <div class="mt-6 rounded-3xl border border-line bg-white p-8 text-center">
          <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-2xl text-emerald-700"><app-icon name="badge-check" /></span>
          <h1 class="mt-4 font-display text-3xl font-bold">Thanks! We got your event.</h1>
          <p class="mx-auto mt-2 max-w-md text-ink-2">Our team will check the details and it will show on the Events page once it’s approved.@if (auth.signedIn()) { You can follow its status on the Events page.}</p>
          <div class="mt-6 flex flex-wrap justify-center gap-2">
            <a routerLink="/events" class="apneyy-btn-primary">Back to events</a>
            <button type="button" class="apneyy-btn-outline" (click)="another()">Submit another</button>
          </div>
        </div>
      } @else {
        <p class="apneyy-eyebrow mt-6">Community</p>
        <h1 class="mt-1 font-display text-4xl font-bold tracking-tight">Submit an event</h1>
        <p class="mt-2 text-ink-2">Tell us about a festival, pooja, concert, market or meetup. Our team checks every event before it goes on the site.</p>

        <form class="mt-8 space-y-8" (submit)="submit($event)" novalidate>
          <fieldset class="space-y-4">
            <legend class="font-display text-xl font-bold">The event</legend>
            <label class="block"><span class="apneyy-label">Event name *</span>
              <input class="apneyy-input" name="title" [(ngModel)]="m.title" [maxlength]="limits.title" placeholder="E.g. Diwali Mela in the Park" required />
            </label>
            <label class="block"><span class="apneyy-label">Type of event *</span>
              <select class="apneyy-select" name="category" [(ngModel)]="m.category">
                @for (c of categories; track c.id) { <option [value]="c.id">{{ c.label }}</option> }
              </select>
            </label>
            <label class="block"><span class="apneyy-label">What’s happening?</span>
              <textarea class="apneyy-input" rows="5" name="description" [(ngModel)]="m.description" [maxlength]="limits.description" placeholder="Food, music, who it’s for, parking…"></textarea>
              <span class="apneyy-hint">{{ m.description.length }}/{{ limits.description }}</span>
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block"><span class="apneyy-label">Price</span>
                <input class="apneyy-input" name="price" [(ngModel)]="m.price" maxlength="60" placeholder="Free, $10, $25 at the door" />
              </label>
              <label class="block"><span class="apneyy-label">Tickets or RSVP link</span>
                <input class="apneyy-input" name="ticketUrl" [(ngModel)]="m.ticketUrl" maxlength="500" placeholder="https://" inputmode="url" />
              </label>
            </div>
          </fieldset>

          <fieldset class="space-y-4">
            <legend class="font-display text-xl font-bold">When</legend>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block"><span class="apneyy-label">Starts *</span>
                <span class="flex gap-2"><input type="date" class="apneyy-input" name="startDate" [(ngModel)]="m.startDate" [min]="today" (change)="syncEnd()" required /><input type="time" class="apneyy-input !w-32" name="startTime" [(ngModel)]="m.startTime" required /></span>
              </label>
              <label class="block"><span class="apneyy-label">Ends *</span>
                <span class="flex gap-2"><input type="date" class="apneyy-input" name="endDate" [(ngModel)]="m.endDate" [min]="m.startDate || today" required /><input type="time" class="apneyy-input !w-32" name="endTime" [(ngModel)]="m.endTime" required /></span>
              </label>
            </div>
            <p class="apneyy-hint">Use the local time where the event happens.</p>
          </fieldset>

          <fieldset class="space-y-4">
            <legend class="font-display text-xl font-bold">Where</legend>
            <label class="block"><span class="apneyy-label">Venue name *</span>
              <input class="apneyy-input" name="venueName" [(ngModel)]="m.venueName" maxlength="150" placeholder="Community center, temple, park…" />
            </label>
            <label class="block"><span class="apneyy-label">Street address</span>
              <input class="apneyy-input" name="line1" [(ngModel)]="m.line1" maxlength="150" autocomplete="address-line1" />
            </label>
            <div class="grid gap-4 sm:grid-cols-3">
              <label class="block"><span class="apneyy-label">City *</span><input class="apneyy-input" name="city" [(ngModel)]="m.city" maxlength="100" autocomplete="address-level2" /></label>
              <label class="block"><span class="apneyy-label">State *</span>
                <select class="apneyy-select" name="state" [(ngModel)]="m.state">
                  <option value="">Choose</option>
                  @for (s of states; track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }
                </select>
              </label>
              <label class="block"><span class="apneyy-label">ZIP</span><input class="apneyy-input" name="postalCode" [(ngModel)]="m.postalCode" maxlength="10" inputmode="numeric" autocomplete="postal-code" /></label>
            </div>
          </fieldset>

          <fieldset class="space-y-3">
            <legend class="font-display text-xl font-bold">Photo or flyer</legend>
            <div class="flex flex-wrap items-center gap-4">
              @if (photo()) {
                <img [src]="photo()" alt="Event photo" class="aspect-video w-56 rounded-2xl object-cover ring-1 ring-line" />
              } @else {
                <span class="grid aspect-video w-56 place-items-center rounded-2xl border-2 border-dashed border-line text-sm text-ink-3">No photo yet</span>
              }
              <div class="flex flex-col items-start gap-1.5">
                <label class="apneyy-btn-outline cursor-pointer" [class.opacity-60]="uploading()">
                  {{ uploading() ? 'Uploading…' : photo() ? 'Change photo' : 'Add a photo' }}
                  <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" (change)="onFile($any($event.target))" [disabled]="uploading()" />
                </label>
                @if (photo()) { <button type="button" class="text-sm font-semibold text-brand" (click)="photo.set('')">Remove</button> }
                <span class="apneyy-hint">Wide photos fill the frame; tall flyers are shown whole.</span>
              </div>
            </div>
          </fieldset>

          <fieldset class="space-y-4">
            <legend class="font-display text-xl font-bold">Organizer contact</legend>
            <p class="-mt-2 text-sm text-ink-3">Shown on the event so people can ask questions. Add a phone number or an email.</p>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block"><span class="apneyy-label">Organizer name *</span><input class="apneyy-input" name="orgName" [(ngModel)]="m.orgName" maxlength="100" /></label>
              <label class="block"><span class="apneyy-label">Phone</span><input class="apneyy-input" type="tel" appPhoneFormat name="orgPhone" [(ngModel)]="m.orgPhone" maxlength="30" /></label>
              <label class="block"><span class="apneyy-label">Email</span><input class="apneyy-input" type="email" name="orgEmail" [(ngModel)]="m.orgEmail" maxlength="254" /></label>
              <label class="block"><span class="apneyy-label">Website</span><input class="apneyy-input" name="orgWebsite" [(ngModel)]="m.orgWebsite" maxlength="300" inputmode="url" /></label>
            </div>
          </fieldset>

          <!-- People never see this field, so only a program fills it in. -->
          <div class="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
            <label>Leave this empty <input type="text" name="fax_2" [(ngModel)]="trap" tabindex="-1" autocomplete="off" /></label>
          </div>

          @if (error()) { <p role="alert" class="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{{ error() }}</p> }

          <div class="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-6">
            <p class="mr-auto text-xs text-ink-3">By submitting, you confirm the details are accurate and you may share them.</p>
            <a routerLink="/events" class="apneyy-btn-outline">Cancel</a>
            <button type="submit" class="apneyy-btn-primary" [disabled]="busy() || uploading()">{{ busy() ? 'Sending…' : 'Send for review' }}</button>
          </div>
        </form>
      }
    </div>
  `,
})
export class SubmitEventComponent {
  readonly auth = inject(AuthService);
  private readonly events = inject(EventService);
  private readonly toast = inject(ToastService);

  readonly categories = EVENT_CATEGORIES;
  readonly limits = EVENT_LIMITS;
  readonly states = Object.entries(US_STATES);
  readonly today = new Date().toISOString().slice(0, 10);

  m = blank();
  trap = '';
  readonly photo = signal('');
  readonly busy = signal(false);
  readonly uploading = signal(false);
  readonly error = signal('');
  readonly done = signal(false);

  constructor() {
    inject(SeoService).set({ title: 'Submit an event', description: 'Tell the community about an event near you.', path: '/events/new', noindex: true });
    // Whoever is signed in is known a moment after a page opened by its link; what was typed by then stays.
    const changes = inject(ChangeDetectorRef);
    void this.auth.start().then(() => {
      this.m.orgName ||= this.auth.member()?.displayName || this.auth.user()?.displayName || '';
      this.m.orgEmail ||= this.auth.user()?.email || '';
      changes.markForCheck();
    });
  }

  syncEnd(): void {
    if (!this.m.endDate || this.m.endDate < this.m.startDate) this.m.endDate = this.m.startDate;
  }

  async onFile(el: HTMLInputElement): Promise<void> {
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    this.uploading.set(true);
    try {
      this.photo.set(await this.events.uploadPhoto(f));
    } catch (e: any) {
      this.toast.show(e?.message || 'Upload failed. Please try again.', 'error');
    } finally {
      this.uploading.set(false);
    }
  }

  async submit(ev: Event): Promise<void> {
    ev.preventDefault();
    this.error.set('');
    const m = this.m;
    const tz = timezoneForState(m.state);
    const start = zonedToDate(m.startDate, m.startTime, tz);
    const end = zonedToDate(m.endDate || m.startDate, m.endTime, tz);
    const problem =
      m.title.trim().length < 3 ? 'Add the event name.' :
      !start || !end ? 'Add when it starts and ends.' :
      end < start ? 'The end time is before the start time.' :
      end.getTime() < Date.now() ? 'That time has already passed.' :
      end.getTime() - start.getTime() > EVENT_LIMITS.maxDays * 86400000 ? `Events can last up to ${EVENT_LIMITS.maxDays} days.` :
      !m.venueName.trim() || !m.city.trim() || !m.state ? 'Add the venue name, city and state.' :
      !m.orgName.trim() ? 'Add the organizer’s name.' :
      m.orgPhone.replace(/\D/g, '').length < 7 && !/^\S+@\S+\.\S+$/.test(m.orgEmail.trim()) ? 'Add the organizer’s phone number or email.' :
      '';
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.busy.set(true);
    try {
      const coords = await geocodeVenue({ line1: m.line1, city: m.city, state: m.state, postalCode: m.postalCode });
      await this.events.submit({
        title: m.title,
        description: m.description,
        category: m.category,
        startAt: start!,
        endAt: end!,
        timezone: tz,
        venue: { name: m.venueName, line1: m.line1, city: m.city, state: m.state, postalCode: m.postalCode, lat: coords?.lat ?? null, lng: coords?.lng ?? null },
        photo: this.photo(),
        organizer: { name: m.orgName, phone: m.orgPhone, email: m.orgEmail, website: m.orgWebsite },
        price: m.price,
        ticketUrl: m.ticketUrl,
      }, this.trap);
      this.done.set(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      this.error.set(e instanceof ApiError && e.status !== 500 ? e.message : 'Couldn’t send your event. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  another(): void {
    const { orgName, orgPhone, orgEmail, orgWebsite } = this.m;
    this.m = { ...blank(), orgName, orgPhone, orgEmail, orgWebsite };
    this.photo.set('');
    this.done.set(false);
  }
}

function blank() {
  return {
    title: '',
    description: '',
    category: 'festival' as EventCategory,
    startDate: '',
    startTime: '18:00',
    endDate: '',
    endTime: '21:00',
    venueName: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    orgName: '',
    orgPhone: '',
    orgEmail: '',
    orgWebsite: '',
    price: '',
    ticketUrl: '',
  };
}
