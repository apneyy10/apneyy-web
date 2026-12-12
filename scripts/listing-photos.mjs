/**
 * Listing photos come from the sheet / owners as full-size PNGs on S3 in Europe
 * (often 1.5 to 2 MB each). Showing those on cards made every list page download
 * tens of megabytes. This step downloads each distinct photo once, writes small WebP
 * copies to public/img/l/<key>-<width>.webp and points the data at them.
 *
 * The WebP files are committed, so a build only downloads photos it hasn't seen
 * before. A photo that can't be fetched or converted keeps its original URL.
 *
 * Set APNEYY_PRUNE_PHOTOS=1 on a local build to delete copies no listing uses any more.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export const PHOTO_WIDTHS = [480, 960];
const CONCURRENCY = 8;

export function photoKey(url) {
  return createHash('sha1').update(url).digest('hex').slice(0, 16);
}

const localSrc = key => `/img/l/${key}-960.webp`;

/** Google Drive share links open a web page; this is the file itself. */
function downloadUrl(url) {
  const m = /^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/.exec(url);
  return m ? `https://drive.google.com/uc?export=download&id=${m[1]}` : url;
}

/**
 * Rewrites every business's photos (and logo) to local WebP copies.
 * Never fails the build: on any problem the original URL stays.
 */
export async function optimizePhotos(businesses, root) {
  const dir = join(root, 'public', 'img', 'l');
  mkdirSync(dir, { recursive: true });
  const file = (key, w) => join(dir, `${key}-${w}.webp`);
  const have = key => PHOTO_WIDTHS.every(w => existsSync(file(key, w)));

  const urls = new Set();
  for (const b of businesses) for (const p of b.photos) if (/^https?:\/\//.test(p)) urls.add(p);

  let sharp = null;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.warn('[photos] sharp is not installed; new photos keep their original URLs.');
  }

  const ok = new Map();
  const broken = new Set();
  const todo = [];
  for (const u of urls) {
    const key = photoKey(u);
    if (have(key)) ok.set(u, key);
    else if (sharp) todo.push([u, key]);
  }

  let made = 0;
  const one = async ([u, key]) => {
    try {
      const res = await fetch(downloadUrl(u), { signal: AbortSignal.timeout(30000), redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get('content-type') || '';
      if (type && !type.startsWith('image/') && !type.startsWith('binary/') && !type.includes('octet-stream')) {
        broken.add(u);
        throw new Error(`not an image (${type})`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      for (const w of PHOTO_WIDTHS) {
        await sharp(buf, { failOn: 'none' })
          .rotate()
          .resize({ width: w, height: Math.round((w * 3) / 4), fit: 'inside', withoutEnlargement: true })
          .flatten({ background: '#ffffff' })
          .webp({ quality: 72, effort: 4 })
          .toFile(file(key, w));
      }
      ok.set(u, key);
      made++;
    } catch (e) {
      for (const w of PHOTO_WIDTHS) if (existsSync(file(key, w))) unlinkSync(file(key, w));
      console.warn(`[photos] kept original for ${u.slice(0, 90)}: ${e.message}`);
    }
  };
  for (let i = 0; i < todo.length; i += CONCURRENCY) await Promise.all(todo.slice(i, i + CONCURRENCY).map(one));

  // A link that isn't a picture at all would show as a broken image; the card shows
  // the category photo instead.
  for (const b of businesses) b.photos = b.photos.filter(p => !broken.has(p)).map(p => (ok.has(p) ? localSrc(ok.get(p)) : p));
  console.log(`[photos] ${urls.size} distinct photos: ${ok.size} optimized (${made} new), ${broken.size} not pictures (dropped), ${urls.size - ok.size - broken.size} left as-is`);
  return new Set([...ok.values()]);
}

/** Removes WebP copies whose key isn't in `keep`. */
export function prunePhotos(keep, root) {
  const dir = join(root, 'public', 'img', 'l');
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const f of readdirSync(dir)) {
    const key = f.replace(/-\d+\.webp$/, '');
    if (!keep.has(key)) {
      unlinkSync(join(dir, f));
      n++;
    }
  }
  return n;
}
