/**
 * Listings that rank the same take turns: their order changes once a day and stays the same all day, so the page
 * numbers fit together. The same sums are in apneyy-api (src/domain/turns.ts) for search, and in scripts/turns.mjs
 * for the build. Keep the three the same.
 */
const PRIME = 67108859;

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (((h ^ (h >>> 16)) >>> 0) % (PRIME - 1)) + 1;
}

/** The day changes at 09:00 UTC, when it is night all over the US. */
const dayNumber = (now: Date) => hash(String(Math.floor((now.getTime() / 3_600_000 - 9) / 24)));

/**
 * Today's order of a list from the build. `ties` are the lengths of its stretches of equal listings, from the top;
 * nobody leaves their stretch. Listings after the last stretch stay where they are.
 */
export function takeTurns<T extends { id: string }>(list: T[], ties: number[] | undefined, now: Date): T[] {
  if (!ties?.length) return list;
  const day = dayNumber(now);
  const out: T[] = [];
  for (const n of ties) {
    const equals = list.slice(out.length, out.length + n).map(e => ({ e, turn: (hash(e.id) * day) % PRIME }));
    out.push(...equals.sort((a, b) => a.turn - b.turn).map(x => x.e));
  }
  return [...out, ...list.slice(out.length)];
}
