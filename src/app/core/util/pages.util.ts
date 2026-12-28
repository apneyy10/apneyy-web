/** Rows on one page of a list. */
export const PAGE_SIZE = 10;

/** The page number in an address (`?page=3`). Anything else is the first page. */
export function pageParam(v: unknown): number {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : 1;
}

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE));

export const pageOf = <T>(list: T[], page: number): T[] => list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

/** A page number in the pager, or a gap ("…") when `page` is null. */
export interface PageSlot {
  key: string;
  page: number | null;
  /** Phones have room for fewer numbers. CSS picks, so prerendered pages are right on every screen. */
  on: 'all' | 'phone' | 'wide';
}

/** The numbers that fit in `slots` places: always the first and last page, and the ones around the current page. */
function numbers(page: number, pages: number, slots: 5 | 7): Set<number> {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (pages <= slots) return new Set(range(1, pages));
  const run = slots - 2;
  const beside = (slots - 5) / 2;
  if (page <= run - beside) return new Set([...range(1, run), pages]);
  if (page > pages - run + beside) return new Set([1, ...range(pages - run + 1, pages)]);
  return new Set([1, ...range(page - beside, page + beside), pages]);
}

export function pageSlots(page: number, pages: number): PageSlot[] {
  const sets = { phone: numbers(page, pages, 5), wide: numbers(page, pages, 7) };
  const on = (phone: boolean, wide: boolean) => (phone && wide ? 'all' : phone ? 'phone' : 'wide');
  const last = { phone: 0, wide: 0 };
  const out: PageSlot[] = [];
  for (const n of [...new Set([...sets.phone, ...sets.wide])].sort((a, b) => a - b)) {
    const phone = sets.phone.has(n);
    const wide = sets.wide.has(n);
    const phoneGap = phone && n - last.phone > 1;
    const wideGap = wide && n - last.wide > 1;
    if (phoneGap || wideGap) out.push({ key: `gap-${n}`, page: null, on: on(phoneGap, wideGap) });
    out.push({ key: String(n), page: n, on: on(phone, wide) });
    if (phone) last.phone = n;
    if (wide) last.wide = n;
  }
  return out;
}
