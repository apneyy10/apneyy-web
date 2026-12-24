import { Injectable, computed, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

/** A signed-in person, as the API returns them. */
export interface AccountUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
}

/** A refused or failed request. `message` is a sentence people can read; `code` is stable. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

type Params = Record<string, string | number | boolean | Date | null | undefined>;
interface Tokens {
  user: AccountUser;
  accessToken: string;
  /** Seconds. */
  expiresIn: number;
  /** Only when signing in or up. */
  refreshToken?: string;
}
interface Stored {
  refreshToken: string;
  user: AccountUser;
}

const STORE_KEY = 'apneyy.session';
const TIMEOUT_MS = 30_000;

/**
 * Talks to the Apneyy API (repo apneyy-api) and keeps the person signed in:
 * a short-lived access token in memory, and a longer-lived one in this browser
 * that fetches the next. Same file on all three sites.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly _user = signal<AccountUser | null>(null);
  readonly user = this._user.asReadonly();
  readonly signedIn = computed(() => !!this._user());

  private refreshToken = '';
  private accessToken = '';
  private accessUntil = 0;
  private refreshing: Promise<void> | null = null;
  private readonly restored: Promise<void>;

  constructor() {
    const saved = this.read();
    if (saved) {
      this.refreshToken = saved.refreshToken;
      this._user.set(saved.user);
    }
    // Offline at startup: stay signed in with what we have; later requests try again.
    this.restored = saved ? this.refresh().catch(() => undefined) : Promise.resolve();
    // Signing in or out in another tab applies here too.
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', e => {
        if (e.key !== STORE_KEY && e.key !== null) return;
        const now = this.read();
        if (now?.refreshToken === this.refreshToken) return;
        this.accessToken = '';
        this.refreshToken = now?.refreshToken ?? '';
        this._user.set(now?.user ?? null);
      });
    }
  }

  /** Resolves once we know whether the saved sign-in still works. */
  async ready(): Promise<AccountUser | null> {
    await this.restored;
    return this._user();
  }

  get<T>(path: string, params: Params = {}): Promise<T> {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v == null || v === '') continue;
      q.set(k, v instanceof Date ? v.toISOString() : String(v));
    }
    const qs = q.toString();
    return this.request<T>('GET', qs ? `${path}?${qs}` : path);
  }
  post<T = void>(path: string, body: object = {}): Promise<T> {
    return this.request<T>('POST', path, body);
  }
  put<T = void>(path: string, body: object): Promise<T> {
    return this.request<T>('PUT', path, body);
  }
  patch<T = void>(path: string, body: object): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }
  delete<T = void>(path: string, body: object = {}): Promise<T> {
    return this.request<T>('DELETE', path, body);
  }

  async signIn(email: string, password: string): Promise<AccountUser> {
    return this.start(await this.send<Tokens>('POST', '/auth/signin', { email: email.trim(), password }));
  }

  async signUp(input: { name: string; email: string; password: string; site: 'web' | 'business'; sendVerification: boolean }): Promise<AccountUser> {
    return this.start(await this.send<Tokens>('POST', '/auth/signup', { ...input, email: input.email.trim() }));
  }

  /** Signs out of this browser right away; the server forgets the session in the background. */
  signOut(): void {
    const refreshToken = this.refreshToken;
    this.end();
    if (refreshToken) this.send('POST', '/auth/signout', { refreshToken }).catch(() => undefined);
  }

  /** Re-reads the account, so a freshly confirmed email shows up. */
  async reloadUser(): Promise<void> {
    this.setUser(await this.get<AccountUser>('/auth/me'));
  }

  async updateName(displayName: string): Promise<void> {
    this.setUser(await this.patch<AccountUser>('/auth/me', { displayName: displayName.trim() }));
  }

  // ---- Requests --------------------------------------------------------------

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    // Public pages are the same for everyone; without a token they can be cached and skip a preflight.
    if (!this.refreshToken || path.startsWith('/public/')) return this.send<T>(method, path, body);
    if (Date.now() >= this.accessUntil || !this.accessToken) await this.refresh();
    try {
      return await this.send<T>(method, path, body, this.accessToken);
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 401) throw e;
      await this.refresh();
      return this.send<T>(method, path, body, this.accessToken);
    }
  }

  private async send<T>(method: string, path: string, body?: object, token = ''): Promise<T> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(environment.apiUrl + path, {
        method,
        signal: ctrl.signal,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (res.status === 204) return undefined as T;
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, data?.code || 'server_error', data?.message || 'Something went wrong. Please try again.');
      return data as T;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(0, 'offline', 'We couldn’t reach the server. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- Session ---------------------------------------------------------------

  /** One refresh at a time, shared by every request that needs it. */
  private refresh(): Promise<void> {
    this.refreshing ??= (async () => {
      const refreshToken = this.refreshToken;
      try {
        const t = await this.send<Tokens>('POST', '/auth/refresh', { refreshToken });
        // They signed out or switched accounts while this was on its way.
        if (this.refreshToken === refreshToken) this.keep(t);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401 && this.refreshToken === refreshToken) this.end();
        throw e;
      }
    })().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private start(t: Tokens): AccountUser {
    this.refreshToken = t.refreshToken ?? '';
    this.keep(t);
    return t.user;
  }

  private keep(t: Tokens): void {
    this.accessToken = t.accessToken;
    this.accessUntil = Date.now() + (t.expiresIn - 60) * 1000;
    this.setUser(t.user);
  }

  private setUser(user: AccountUser): void {
    if (!this.refreshToken) return;
    this._user.set(user);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ refreshToken: this.refreshToken, user } satisfies Stored));
    } catch {
      // Storage is off: signed in until this tab closes.
    }
  }

  private end(): void {
    this.refreshToken = this.accessToken = '';
    this.accessUntil = 0;
    this._user.set(null);
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      // Nothing stored.
    }
  }

  private read(): Stored | null {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null') as Stored | null;
      return s?.refreshToken && s.user?.uid ? s : null;
    } catch {
      return null;
    }
  }
}
