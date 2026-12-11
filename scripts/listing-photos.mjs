/**
 * Listing photos copied onto the site as small WebP files.
 *
 * Imported listings point at large stock PNGs (often 1.5 MB each) on a bucket in Europe,
 * and some point at Google Drive "view" pages that aren't images at all. A page of cards
 * pulled 15-45 MB. At build time each distinct remote photo is downloaded once, resized to
 * WIDTHS and written to public/img/l/<hash>-<width>.webp; listings then use the local
 * /img/l/<hash>-960.webp path (the app adds a srcset with the 480 version).
 *
 * Files already on disk are reused (Amplify caches public/img/l between builds), so only
 * new photos are downloaded. A photo that can't be fetched keeps its original URL, except
 * Drive "view" pages, which never render and are dropped (the card shows its category photo).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const WIDTHS = [480, 960];
const LOCAL_PREFIX = '/img/l/';

const hashOf = url => createHash('sha1').update(url).digest('hex').slice(0, 16);

/** Photos we host ourselves (CloudFront uploads, bundled images) are left alone. */
function isRemoteStock(url) {
  if (!/^https?:\/\//i.test(url)) return false;
  return !/cloudfront\.net\//i.test(url);
}

function driveId(url) {
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/i.exec(url);
  return m ? m[1] : null;
}

async function download(url) {
  const id = driveId(url);
  const src = id ? `https://drive.google.com/uc?export=download&id=${id}` : url;
  const res = await fetch(src, { signal: AbortSignal.timeout(30000), redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/') && !type.startsWith('application/octet-stream') && !type.startsWith('binary/')) {
    throw new Error(`not an image (${type || 'no type'})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Rewrites every business's photos (and logo) to local WebP copies. Mutates `businesses`.
 * @param {Array<{photos: string[], logo: string}>} businesses
 * @param {string} publicDir path to public/
 */
export async function localizePhotos(businesses, publicDir) {
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.warn('[photos] sharp not installed; listing photos keep their original URLs.');
    return;
  }
  const outDir = join(publicDir, 'img', 'l');
  mkdirSync(outDir, { recursive: true });
  const fileOf = (h, w) => join(outDir, `${h}-${w}.webp`);

  const urls = new Set();
  for (const b of businesses) {
    for (const p of b.photos) if (isRemoteStock(p)) urls.add(p);
    if (b.logo && isRemoteStock(b.logo)) urls.add(b.logo);
  }

  const mapped = new Map(); // remote url -> local path, or '' to drop
  let reused = 0;
  let made = 0;
  const failed = [];
  const one = async url => {
    const h = hashOf(url);
    if (WIDTHS.every(w => existsSync(fileOf(h, w)))) {
      mapped.set(url, `${LOCAL_PREFIX}${h}-960.webp`);
      reused++;
      return;
    }
    try {
      const buf = await download(url);
      for (const w of WIDTHS) {
        await sharp(buf, { failOn: 'none' })
          .rotate()
          .resize({ width: w, withoutEnlargement: true })
          .webp({ quality: w > 600 ? 70 : 72, effort: 4 })
          .toFile(fileOf(h, w));
      }
      mapped.set(url, `${LOCAL_PREFIX}${h}-960.webp`);
      made++;
    } catch (e) {
      failed.push(`${url.slice(0, 90)} (${e.message})`);
      mapped.set(url, driveId(url) ? '' : url);
    }
  };
  const list = [...urls];
  for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(one));

  const map = u => (mapped.has(u) ? mapped.get(u) : u);
  for (const b of businesses) {
    b.photos = b.photos.map(map).filter(Boolean);
    if (b.logo) b.logo = map(b.logo);
  }
  // Drop copies no listing uses any more, so they aren't deployed or cached forever
  // (only after a clean run, so a network hiccup never wipes the cache).
  const keep = new Set();
  for (const local of mapped.values()) if (local.startsWith(LOCAL_PREFIX)) for (const w of WIDTHS) keep.add(local.slice(LOCAL_PREFIX.length).replace('-960.webp', `-${w}.webp`));
  let pruned = 0;
  if (list.length && !failed.length) {
    for (const f of readdirSync(outDir)) if (!keep.has(f)) (rmSync(join(outDir, f)), pruned++);
  }
  console.log(`[photos] ${list.length} remote photos: ${made} converted, ${reused} reused, ${failed.length} failed, ${pruned} old files removed`);
  for (const f of failed.slice(0, 10)) console.warn(`[photos]   ✗ ${f}`);
}
