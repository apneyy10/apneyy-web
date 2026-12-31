// Whose turn it is among listings that rank the same, lowest first. The same sums as src/app/core/util/turns.util.ts
// and apneyy-api's src/domain/turns.ts; keep the three the same.
const PRIME = 67108859;

function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (((h ^ (h >>> 16)) >>> 0) % (PRIME - 1)) + 1;
}

export function turnsOn(now) {
  const day = hash(String(Math.floor((now.getTime() / 3_600_000 - 9) / 24)));
  return id => (hash(id) * day) % PRIME;
}
