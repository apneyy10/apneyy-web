/**
 * Generic pictures the first import gave every listing. They aren't of the business, so the site shows a
 * labelled sample photo instead. Same rule as ownPhotos() in src/app/core/util/entry.util.ts.
 */
const GENERIC_PHOTO = /^https:\/\/(apneyyimages\.s3\.|drive\.google\.com\/)/;
export const ownPhotos = photos => photos.filter(p => !GENERIC_PHOTO.test(p));
