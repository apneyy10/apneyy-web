/**
 * Show/hide switches for parts of the site. Admins flip them on the support portal's
 * "Site sections" page, which saves them in categories/siteFeatures (field `web`).
 * The build snapshots that into /data/features.json and the browser re-reads it live,
 * so a change shows on the next page load. These defaults apply to anything not saved.
 */
export const FEATURE_DEFAULTS = {
  /** Guided spotlight tour on home and search, plus the footer "Take the quick tour" link. */
  tour: false,
  /** Small 'Apneyy · “our own”' line above the home headline. */
  homeTagline: false,
  /** Line under the home headline ("Shops, salons, restaurants… free for everyone."). */
  homeSubtitle: false,
  /** Home hero stats strip (Businesses / Cities / Languages counts). */
  homeStats: false,
  /** Home page "Explore by city" (Near you) section. The /cities and /city pages stay up. */
  homeCities: false,
  /** Home page red "Speak your language" band. Language filters on search stay. */
  homeLanguages: false,
  /** Home "Food that respects your plate" (pure veg, Jain, halal, vegan). */
  homeDiets: false,
  /** Home "For business owners / Your community is already looking for you" banner. */
  homeBusinessCta: false,
  /** Home "Questions, answered" FAQ (and its FAQ rich-result data). */
  homeFaq: false,
  /** Business page "Why it’s on Apneyy" (community connection chips). */
  businessConnections: false,
  /** Business page "Order online" (delivery app links). */
  businessOrderOnline: false,
  /** Price ($–$$$$) on listing cards and the Price filter on Explore. */
  listingPrice: false,
  /** "Cities" link in the top nav, mobile menu and footer ("All cities"). The /cities pages stay up. */
  navCities: false,
};

export type Features = typeof FEATURE_DEFAULTS;

/** Saved values (only booleans for known keys) over the defaults. */
export function mergeFeatures(saved: unknown): Features {
  const out = { ...FEATURE_DEFAULTS };
  if (saved && typeof saved === 'object') {
    for (const k of Object.keys(out) as (keyof Features)[]) {
      const v = (saved as Record<string, unknown>)[k];
      if (typeof v === 'boolean') out[k] = v;
    }
  }
  return out;
}
