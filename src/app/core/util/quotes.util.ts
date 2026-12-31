/**
 * What the button on a listing asks for. "insurance" and "quote" are both "Get Quote"; insurance has its own questions.
 * Everything else is "Send Enquiry".
 */
export type AskForm = 'insurance' | 'quote' | 'enquiry';

/** Work that is priced per job, so people ask for a quote first. Real estate isn't open for listings yet. */
const QUOTE_CATEGORIES = new Set(['catering', 'event_planner', 'banquet_hall', 'photography', 'videography', 'dj_music', 'real_estate']);

/**
 * Insurance counts as an extra category too. The others only as the main one: a restaurant that also caters is still
 * mostly asked about other things.
 */
export function askFormFor(category: string, extra: string[] = []): AskForm {
  if (category === 'insurance' || extra.includes('insurance')) return 'insurance';
  return QUOTE_CATEGORIES.has(category) ? 'quote' : 'enquiry';
}
