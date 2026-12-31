/**
 * Formats a US or Canadian number while it is typed: 5595380882 becomes (559) 538-0882.
 * A typed or pasted +1 is dropped.
 * Anything that isn't a plain +1 number (another country code, an extension,
 * too many digits) is left as typed, so the validator can point it out.
 */
export function formatPhoneNumber(raw: string): string {
  const s = raw.trim();
  if (/[^\d\s().+\-\u2010-\u2015\u00a0]/.test(s) || /^\+\s*[^1\s]/.test(s) || s === '+') return raw;
  const d = s.replace(/\D/g, '').replace(/^1/, '');
  if (d.length > 10) return raw;
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Where the caret goes after formatting: behind the same number of digits. */
export function caretAfterDigits(formatted: string, digits: number): number {
  if (digits <= 0) return 0;
  for (let i = 0, seen = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]) && ++seen === digits) return i + 1;
  }
  return formatted.length;
}

/** Only a first check. The API knows which numbers really exist. */
export function looksLikePhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return raw.trim().startsWith('+') ? digits.length >= 8 && digits.length <= 15 : digits.length === 10 || (digits.length === 11 && digits[0] === '1');
}
