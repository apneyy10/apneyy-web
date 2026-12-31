import { Injectable, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AccountUser, ApiError, ApiService } from '../api/api.service';
import { Member } from '../models/member.model';

/** Shopper sign-in and profile. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private started: Promise<void> | null = null;

  /** False until we know whether someone is signed in. Prerendered pages are always signed out. */
  readonly ready = signal(false);
  readonly user = computed<AccountUser | null>(() => (this.ready() ? this.api.user() : null));
  readonly member = signal<Member | null>(null);
  readonly signedIn = computed(() => !!this.user());
  readonly firstName = computed(() => (this.member()?.displayName || this.user()?.displayName || '').split(' ')[0] || 'there');
  private readonly uid = computed(() => this.user()?.uid ?? '');

  constructor() {
    // The profile follows whoever is signed in, also when that changes in another tab.
    effect(() => {
      const uid = this.uid();
      untracked(() => {
        this.member.set(null);
        if (uid) void this.loadMember(uid);
      });
    });
  }

  /** Called at startup. */
  restore(): void {
    void this.start();
  }

  /** Resolves once the saved sign-in has been restored (or ruled out). */
  start(): Promise<void> {
    if (!this.browser) return Promise.resolve();
    this.started ??= this.api.ready().then(() => this.ready.set(true));
    return this.started;
  }

  private async loadMember(uid: string): Promise<void> {
    const u = this.api.user()!;
    let m: Member;
    try {
      m = await this.api.get<Member>('/me/member');
    } catch (e) {
      console.warn('Profile not loaded', e);
      m = { displayName: u.displayName, email: u.email, photoURL: u.photoURL, savedIds: [], homeCity: '', phone: '', postalCode: '', birthDate: '', workField: '', workOther: '' };
    }
    if (this.uid() === uid) this.member.set(m);
  }

  async updateMember(patch: Partial<Omit<Member, 'email'>>): Promise<void> {
    this.member.set(await this.api.patch<Member>('/me/member', patch));
    // The API keeps the account name in step with the profile.
    if (patch.displayName) await this.api.reloadUser().catch(() => undefined);
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.start();
    await this.api.signIn(email, password);
  }

  async signUp(name: string, email: string, password: string): Promise<void> {
    await this.start();
    await this.api.signUp({ name: name.trim(), email, password, site: 'web', sendVerification: true });
  }

  async resetPassword(email: string): Promise<void> {
    await this.api.post('/auth/password/forgot', { email: email.trim(), site: 'web' });
  }

  async signOut(): Promise<void> {
    this.api.signOut();
  }
}

/** Turns a failed sign-in or signup into a sentence people can act on. */
export function authErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return 'Something went wrong. Please try again.';
  switch (e.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match. Try again or reset your password.';
    case 'email_in_use':
      return 'An account with this email already exists. Try signing in instead.';
    default:
      return e.message;
  }
}
