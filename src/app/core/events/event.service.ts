import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom, catchError, of } from 'rxjs';
import { firebase } from '../firebase/firebase';
import { AuthService } from '../auth/auth.service';
import { environment } from '../../../environments/environment';
import { CommunityEvent, EventCategory, EventJson, EventVenue, EventOrganizer, fromFirestore, fromJson } from './event.model';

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

/**
 * Community events. The page first shows the snapshot published with the site
 * (/data/events.json, so it prerenders and costs no reads), then listens live
 * to approved events, so one approved in the support portal appears at once
 * without a rebuild. Past events drop off.
 */
@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  private readonly auth = inject(AuthService);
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
  private unsubscribe: (() => void) | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Snapshot first, then live updates (browser only). Safe to call repeatedly. */
  async start(): Promise<void> {
    if (!this.snapshotLoaded) {
      this.snapshotLoaded = true;
      const data = await firstValueFrom(this.http.get<{ events: EventJson[] }>('/data/events.json').pipe(catchError(() => of(null))));
      if (!this.unsubscribe) this.all.set((data?.events ?? []).map(fromJson));
      this.loaded.set(true);
    }
    if (!this.browser || this.unsubscribe) return;
    this.timer = setInterval(() => this.zone.run(() => this.clock.set(Date.now())), 60_000);
    try {
      const { db, fs } = await firebase();
      const q = fs.query(fs.collection(db, 'events'), fs.where('status', '==', 'verified'), fs.limit(500));
      this.unsubscribe = fs.onSnapshot(
        q,
        snap => this.zone.run(() => {
          this.all.set(snap.docs.map(d => fromFirestore(d.id, d.data())));
          this.loaded.set(true);
        }),
        () => {
          // Rules not deployed yet, or offline: keep the snapshot.
          this.unsubscribe = null;
        }
      );
    } catch {
      /* keep the snapshot */
    }
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** One event: from what's loaded, else a live read (it may have just been approved). */
  async get(id: string): Promise<CommunityEvent | null> {
    await this.start();
    const known = this.all().find(e => e.id === id);
    if (known) return known;
    if (!this.browser) return null;
    try {
      const { db, fs } = await firebase();
      const snap = await fs.getDoc(fs.doc(db, 'events', id));
      return snap.exists() ? fromFirestore(snap.id, snap.data()) : null;
    } catch {
      return null;
    }
  }

  /** The signed-in shopper's own submissions, any status. */
  async mine(): Promise<CommunityEvent[]> {
    const uid = this.auth.user()?.uid;
    if (!uid) return [];
    const { db, fs } = await firebase();
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'events'), fs.where('submittedBy', '==', uid), fs.limit(50)));
    return snap.docs.map(d => fromFirestore(d.id, d.data())).sort((a, b) => b.startAt.getTime() - a.startAt.getTime());
  }

  /** Sends an event for review. It stays private until staff approve it. */
  async submit(s: EventSubmission): Promise<string> {
    const user = this.auth.user();
    if (!user) throw new Error('signed-out');
    const { db, fs } = await firebase();
    const ref = await fs.addDoc(fs.collection(db, 'events'), {
      title: s.title.trim(),
      description: s.description.trim(),
      category: s.category,
      startAt: fs.Timestamp.fromDate(s.startAt),
      endAt: fs.Timestamp.fromDate(s.endAt),
      timezone: s.timezone,
      venue: {
        name: s.venue.name.trim(),
        line1: s.venue.line1.trim(),
        city: s.venue.city.trim(),
        state: s.venue.state.trim().toUpperCase(),
        postalCode: s.venue.postalCode.trim(),
        lat: s.venue.lat,
        lng: s.venue.lng,
      },
      photo: s.photo,
      organizer: {
        name: s.organizer.name.trim(),
        phone: s.organizer.phone.trim(),
        email: s.organizer.email.trim(),
        website: s.organizer.website.trim(),
      },
      price: s.price.trim(),
      ticketUrl: s.ticketUrl.trim(),
      status: 'pending',
      source: 'member',
      submittedBy: user.uid,
      submitterName: (this.auth.member()?.displayName || user.displayName || '').slice(0, 80),
      createdAt: fs.serverTimestamp(),
      updatedAt: fs.serverTimestamp(),
    });
    return ref.id;
  }

  /** Withdraw one of your own events while it's still waiting for review. */
  async withdraw(id: string): Promise<void> {
    const { db, fs } = await firebase();
    await fs.deleteDoc(fs.doc(db, 'events', id));
  }

  /**
   * Uploads an event photo through the same S3 signer the portals use. The photo
   * is fitted into 16:9 in the browser: wide photos are cropped to fill, tall
   * flyers are shown whole on a blurred backdrop so no text is cut off.
   */
  async uploadPhoto(file: File): Promise<string> {
    if (!environment.uploads.signerUrl) throw new Error('Photo uploads aren’t available right now.');
    const { auth } = await firebase();
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in again.');
    const blob = await fitTo16x9(file);
    const token = await user.getIdToken();
    const res = await fetch(environment.uploads.signerUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind: 'cover', contentType: blob.type, size: blob.size }),
    });
    if (!res.ok) throw new Error(res.status === 401 ? 'Your sign-in expired. Refresh and try again.' : 'Couldn’t start the upload.');
    const signed = (await res.json()) as { url: string; fields: Record<string, string>; publicUrl: string };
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
