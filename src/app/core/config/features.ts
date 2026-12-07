/**
 * On/off switches for parts of the site. Set a flag to false to hide that part
 * without deleting it; set it back to true (and redeploy) to bring it back.
 */
export const features = {
  /** Guided spotlight tour on home and search, plus the footer "Take the quick tour" link. */
  tour: false,
  /** Home page "Explore by city" (Near you) section. The /cities and /city pages stay up. */
  homeCities: false,
  /** Home page red "Speak your language" band. Language filters on search stay. */
  homeLanguages: false,
};
