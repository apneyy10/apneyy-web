/**
 * On/off switches for parts of the site. Set a flag to false to hide that part
 * without deleting it; set it back to true (and redeploy) to bring it back.
 */
export const features = {
  /** Guided spotlight tour on home and search, plus the footer "Take the quick tour" link. */
  tour: false,
  /** Small 'Apneyy · “our own”' line above the home headline. */
  homeTagline: false,
  /** Line under the home headline ("Desi restaurants, grocers, salons… free for everyone."). */
  homeSubtitle: false,
  /** Home hero stats strip (Businesses / Cities / Languages counts). */
  homeStats: false,
  /** Home page "Explore by city" (Near you) section. The /cities and /city pages stay up. */
  homeCities: false,
  /** Home page red "Speak your language" band. Language filters on search stay. */
  homeLanguages: false,
  /** Home "For business owners / Your community is already looking for you" banner. */
  homeBusinessCta: false,
  /** Home "Questions, answered" FAQ (and its FAQ rich-result data). */
  homeFaq: false,
};
