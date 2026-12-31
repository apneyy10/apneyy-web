import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom, catchError, of } from 'rxjs';
import { ApiService } from '../api/api.service';
import { poll } from '../api/poll';
import { CommunityEvent, EventCategory, EventJson, EventVenue, EventOrganizer, fromApi, fromJson } from './event.model';

export interface EventSubmission {
  title: string;
  description: string;
  category: EventCategory;
  startAt: Date;
  endAt: Date;
  timezone: string;
  venue: EventVenue;
  photo: string;
  organizer: EventOrganizer;
  price: string;
  ticketUrl: string;
}

const REFRESH_MS = 60_000;

/**
 * Community events. The page first shows the snapshot published with the site
 * (/data/events.json, so it prerenders), then keeps itself current from the API,
 * so one approved in the support portal appears without a rebuild. Past events
 * drop off.
 */
@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly all = signal<CommunityEvent[]>([]);
  readonly loaded = signal(false);
  /** Bumps every minute so events that just ended drop off. */
  private readonly clock = signal(Date.now());

  readonly upcoming = computed(() => {
    const now = this.clock();
    return this.all()
      .filter(e => e.status === 'verified' && e.endAt.getTime() >= now)
      .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  });

  private snapshotLoaded = false;
  private stopPolling: (() => void) | null = null;

  /** Snapshot first, then live updates (browser only). Safe to call repeatedly. */
  async start(): Promise<void> {
    if (!this.snapshotLoaded) {
      this.snapshotLoaded = true;
      const data = await firstValueFrom(this.http.get<{ events: EventJson[] }>('/data/events.json').pipe(catchError(() => of(null))));
      if (!this.stopPolling) this.all.set((data?.events ?? []).map(fromJson));
      this.loaded.set(true);
    }
    if (!this.browser) return;
    this.stopPolling ??= poll(async () => {
      this.clock.set(Date.now());
      const { items } = await this.api.get<{ items: Record<string, unknown>[] }>('/public/events');
      this.all.set(items.map(fromApi));
    }, REFRESH_MS);
  }

  stop(): void {
    this.stopPolling?.();
    this.stopPolling = null;
  }

  /** One event: from what's loaded, else from the API (it may have just been approved). */
  async get(id: string): Promise<CommunityEvent | null> {
    await this.start();
    const known = this.all().find(e => e.id === id);
    if (known) return known;
    if (!this.browser) return null;
    try {
      return fromApi(await this.api.get(`/public/events/${encodeURIComponent(id)}`));
    } catch {
      return null;
    }
  }

  /** The signed-in shopper's own submissions, any status. */
  async mine(): Promise<CommunityEvent[]> {
    const { items } = await this.api.get<{ items: Record<string, unknown>[] }>('/me/events');
    return items.map(fromApi);
  }

  /** Sends an event for review. It stays private until staff approve it. `website` is the form's trap for programs. */
  async submit(event: EventSubmission, website = ''): Promise<string> {
    const signedIn = !!(await this.api.ready());
    return (await this.api.post<{ id: string }>(signedIn ? '/me/events' : '/public/events', signedIn ? event : { ...event, website })).id;
  }

  /** Withdraw one of your own events while it's still waiting for review. */
  async withdraw(id: string): Promise<void> {
    await this.api.delete(`/me/events/${encodeURIComponent(id)}`);
  }

  /**
   * Uploads an event photo straight to S3 with a one-time permission from the API. It
   * is fitted into 16:9 in the browser: wide photos are cropped to fill, tall
   * flyers are shown whole on a blurred backdrop so no text is cut off.
   */
  async uploadPhoto(file: File): Promise<string> {
    const blob = await fitTo16x9(file);
    const photo = { contentType: blob.type, size: blob.size };
    const [path, body] = (await this.api.ready()) ? ['/me/uploads', { kind: 'cover', ...photo }] : ['/public/events/photo', photo];
    const signed = await this.api.post<{ url: string; fields: Record<string, string>; publicUrl: string }>(path as string, body as object);
    const form = new FormData();
    Object.entries(signed.fields).forEach(([k, v]) => form.append(k, v));
    form.append('file', blob);
    const up = await fetch(signed.url, { method: 'POST', body: form });
    if (!up.ok) throw new Error('The upload was refused. Try a smaller photo.');
    return signed.publicUrl;
  }
}

async function fitTo16x9(file: File): Promise<Blob> {
  if (!/^image\//.test(file.type)) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  if (file.size > 20 * 1024 * 1024) throw new Error('That photo is over 20 MB. Choose a smaller one.');
  const img = await createImageBitmap(file).catch(() => {
    throw new Error('We couldn’t read that photo. Try a JPEG or PNG.');
  });
  if (img.width < 400 || img.height < 300) throw new Error('That photo is too small. Use one at least 800 pixels wide.');
  const W = Math.min(1600, Math.max(800, img.width));
  const H = Math.round((W * 9) / 16);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const ratio = img.width / img.height;
  const cover = (scaleBy: number) => {
    const s = Math.max(W / img.width, H / img.height) * scaleBy;
    const w = img.width * s;
    const h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  };
  if (ratio >= 1.3) {
    cover(1);
  } else {
    ctx.filter = 'blur(28px) brightness(0.85)';
    cover(1.1);
    ctx.filter = 'none';
    const s = Math.min(W / img.width, H / img.height);
    const w = img.width * s;
    const h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }
  img.close();
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/webp', 0.82));
  if (blob && blob.type === 'image/webp') return blob;
  const jpg = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.85));
  if (!jpg) throw new Error('We couldn’t prepare that photo.');
  return jpg;
}
