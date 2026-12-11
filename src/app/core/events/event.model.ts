/**
 * Community events: `events/{id}`. Signed-in shoppers submit them here as
 * 'pending'; staff review, edit, approve ('verified') or reject them in the
 * support portal. Only 'verified' events are public.
 * Same file as apneyy-admin src/app/core/models/event.model.ts (plus the extras
 * at the bottom). Keep categories and limits in step with firestore.rules.
 */
export type EventStatus = 'pending' | 'verified' | 'rejected';
export type EventSource = 'member' | 'staff';
export type EventCategory =
  | 'festival'
  | 'religious'
  | 'music_dance'
  | 'food'
  | 'family'
  | 'sports'
  | 'business'
  | 'education'
  | 'charity'
  | 'other';

export const EVENT_CATEGORIES: readonly { id: EventCategory; label: string }[] = [
  { id: 'festival', label: 'Festival & celebration' },
  { id: 'religious', label: 'Religious & spiritual' },
  { id: 'music_dance', label: 'Music, dance & arts' },
  { id: 'food', label: 'Food & market' },
  { id: 'family', label: 'Family & kids' },
  { id: 'sports', label: 'Sports & fitness' },
  { id: 'business', label: 'Business & networking' },
  { id: 'education', label: 'Classes & talks' },
  { id: 'charity', label: 'Charity & volunteering' },
  { id: 'other', label: 'Something else' },
];

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  pending: 'Waiting for review',
  verified: 'Live',
  rejected: 'Rejected',
};

export interface EventVenue {
  name: string;
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  lat: number | null;
  lng: number | null;
}

export interface EventOrganizer {
  name: string;
  phone: string;
  email: string;
  website: string;
}

export interface CommunityEvent {
  id: string;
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
  status: EventStatus;
  statusNote: string;
  source: EventSource;
  submittedBy: string;
  submitterName: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  reviewedAt: Date | null;
}

export const EVENT_LIMITS = {
  title: 120,
  description: 2000,
  maxDays: 31,
};

// ---------------------------------------------------------------------------
// Time zones: organizers type the time on the venue's clock.
// ---------------------------------------------------------------------------

/** Minutes the zone is ahead of UTC at that instant (New York in winter: -300). */
export function zoneOffsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const n = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour') % 24, n('minute'), n('second'));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

/** "2026-12-20" + "18:30" on the venue's clock -> the real instant. */
export function zonedToDate(date: string, time: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time || '00:00');
  if (!m || !t) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
  let guess = wall - zoneOffsetMinutes(new Date(wall), timeZone) * 60000;
  // A second pass settles days when the clocks change.
  guess = wall - zoneOffsetMinutes(new Date(guess), timeZone) * 60000;
  return new Date(guess);
}

/** The instant as the venue's "YYYY-MM-DD" and "HH:mm", for form inputs. */
export function dateToZoned(at: Date, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(at);
  const v = (t: string) => parts.find(p => p.type === t)?.value ?? '';
  return { date: `${v('year')}-${v('month')}-${v('day')}`, time: `${v('hour')}:${v('minute')}` };
}

/** "Sat, Dec 20 · 6:30 PM – 10:00 PM EST" in the venue's time zone. */
export function formatEventWhen(start: Date, end: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' });
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
  const zone = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(start).find(p => p.type === 'timeZoneName')?.value ?? '';
  const sameDay = day.format(start) === day.format(end);
  return sameDay
    ? `${day.format(start)} · ${time.format(start)} – ${time.format(end)} ${zone}`.trim()
    : `${day.format(start)}, ${time.format(start)} – ${day.format(end)}, ${time.format(end)} ${zone}`.trim();
}

/**
 * Map coordinates for an address from OpenStreetMap's free geocoder, so the
 * client site can sort events by distance. Null when nothing matched.
 */
export async function geocodeVenue(v: Pick<EventVenue, 'line1' | 'city' | 'state' | 'postalCode'>): Promise<{ lat: number; lng: number } | null> {
  const q = [v.line1, v.city, `${v.state} ${v.postalCode}`.trim()].filter(Boolean).join(', ');
  if (!v.city) return null;
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const hit = (await res.json())?.[0];
    const lat = Number(hit?.lat);
    const lng = Number(hit?.lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat: +lat.toFixed(5), lng: +lng.toFixed(5) } : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Client site extras
// ---------------------------------------------------------------------------

/** Venue time zone from its state (mainland default for states split by zones). */
const STATE_TZ: Record<string, string> = {
  AK: 'America/Anchorage', HI: 'Pacific/Honolulu', AZ: 'America/Phoenix',
  CA: 'America/Los_Angeles', NV: 'America/Los_Angeles', OR: 'America/Los_Angeles', WA: 'America/Los_Angeles',
  CO: 'America/Denver', ID: 'America/Denver', MT: 'America/Denver', NM: 'America/Denver', UT: 'America/Denver', WY: 'America/Denver',
  AL: 'America/Chicago', AR: 'America/Chicago', IA: 'America/Chicago', IL: 'America/Chicago', KS: 'America/Chicago',
  LA: 'America/Chicago', MN: 'America/Chicago', MO: 'America/Chicago', MS: 'America/Chicago', ND: 'America/Chicago',
  NE: 'America/Chicago', OK: 'America/Chicago', SD: 'America/Chicago', TN: 'America/Chicago', TX: 'America/Chicago', WI: 'America/Chicago',
};

export function timezoneForState(state: string): string {
  return STATE_TZ[(state || '').toUpperCase()] ?? 'America/New_York';
}

export const EVENT_CATEGORY_ICONS: Record<EventCategory, string> = {
  festival: 'party-popper', religious: 'landmark', music_dance: 'music', food: 'utensils', family: 'heart',
  sports: 'zap', business: 'briefcase', education: 'book-open', charity: 'hand-heart', other: 'calendar',
};

export function categoryLabel(id: string): string {
  return EVENT_CATEGORIES.find(c => c.id === id)?.label ?? 'Event';
}

/** The JSON shape in /data/events.json (dates as ISO strings). */
export type EventJson = Omit<CommunityEvent, 'startAt' | 'endAt' | 'createdAt' | 'updatedAt' | 'reviewedAt'> & {
  startAt: string;
  endAt: string;
};

export function fromJson(e: EventJson): CommunityEvent {
  return { ...e, startAt: new Date(e.startAt), endAt: new Date(e.endAt), createdAt: null, updatedAt: null, reviewedAt: null };
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const date = (v: unknown): Date | null =>
  v && typeof (v as { toDate?: () => Date }).toDate === 'function' ? (v as { toDate: () => Date }).toDate() : null;

/** A Firestore document (client SDK) as a CommunityEvent. */
export function fromFirestore(id: string, x: Record<string, any>): CommunityEvent {
  const v = x['venue'] ?? {};
  const o = x['organizer'] ?? {};
  const start = date(x['startAt']) ?? new Date(0);
  return {
    id,
    title: str(x['title']),
    description: str(x['description']),
    category: (str(x['category']) || 'other') as EventCategory,
    startAt: start,
    endAt: date(x['endAt']) ?? start,
    timezone: str(x['timezone']) || 'America/New_York',
    venue: { name: str(v.name), line1: str(v.line1), city: str(v.city), state: str(v.state), postalCode: str(v.postalCode), lat: num(v.lat), lng: num(v.lng) },
    photo: str(x['photo']),
    organizer: { name: str(o.name), phone: str(o.phone), email: str(o.email), website: str(o.website) },
    price: str(x['price']),
    ticketUrl: str(x['ticketUrl']),
    status: (str(x['status']) || 'pending') as EventStatus,
    statusNote: str(x['statusNote']),
    source: x['source'] === 'staff' ? 'staff' : 'member',
    submittedBy: str(x['submittedBy']),
    submitterName: str(x['submitterName']),
    createdAt: date(x['createdAt']),
    updatedAt: date(x['updatedAt']),
    reviewedAt: date(x['reviewedAt']),
  };
}

/** An .ics file so shoppers can add the event to their calendar. */
export function toIcs(e: CommunityEvent, url: string): string {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const where = [e.venue.name, e.venue.line1, e.venue.city, `${e.venue.state} ${e.venue.postalCode}`.trim()].filter(Boolean).join(', ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Apneyy//Events//EN', 'BEGIN:VEVENT',
    `UID:${e.id}@apneyy.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(e.startAt)}`, `DTEND:${stamp(e.endAt)}`,
    `SUMMARY:${esc(e.title)}`, `LOCATION:${esc(where)}`, `DESCRIPTION:${esc((e.description ? e.description + '\n\n' : '') + url)}`, `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
