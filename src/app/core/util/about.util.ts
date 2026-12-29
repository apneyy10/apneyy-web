export type AboutPart = { kind: 'text'; text: string; long: boolean } | { kind: 'list'; items: string[]; long: boolean };

/** Chips shown before "View more". A list only slightly longer than this is shown whole. */
export const ABOUT_CHIPS = 12;
const MIN_LIST = 4;

const BULLET = /^(?:[•·▪●◦‣*✓✔➤►–—-]|\d{1,2}[.)])\s+/;

/** The line as a list item, or nothing when it reads like a sentence, a heading, opening hours or contact details. */
function listItem(line: string): string {
  const item = line.trim().replace(BULLET, '').replace(/[,;]$/, '').trim();
  const sentence = /[.!?:]$/.test(item) || item.includes(': ') || item.split(/\s+/).length > 7;
  const contact = /@|https?:|www\./i.test(item) || item.replace(/\D/g, '').length >= 7;
  return item.length > 50 || sentence || contact ? '' : item;
}

function textPart(text: string): AboutPart {
  return { kind: 'text', text, long: text.length > 700 || text.split('\n').length > 8 };
}

/**
 * Owners often type their services one per line, which made a very tall column.
 * Four or more short lines in a row become a list (shown as chips, repeats dropped); all else stays text.
 */
export function aboutParts(description: string): AboutPart[] {
  const parts: AboutPart[] = [];
  let text: string[] = [];
  let run: string[] = [];

  const endText = () => {
    const joined = text.join('\n').replace(/^\s*\n|\s+$/g, '');
    if (joined) parts.push(textPart(joined));
    text = [];
  };
  const endRun = () => {
    const seen = new Set<string>();
    const items = run.map(listItem).filter(i => i && !seen.has(i.toLowerCase()) && seen.add(i.toLowerCase()));
    if (items.length >= MIN_LIST) {
      endText();
      parts.push({ kind: 'list', items, long: items.length > ABOUT_CHIPS + 3 });
    } else {
      text.push(...run);
    }
    run = [];
  };

  for (const line of description.split(/\r?\n/)) {
    // An empty line doesn't end a list: some owners leave one between items.
    if (listItem(line) || (!line.trim() && run.length)) run.push(line);
    else {
      endRun();
      text.push(line);
    }
  }
  endRun();
  endText();
  return parts;
}
