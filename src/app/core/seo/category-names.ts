/**
 * Plural, search-style names for category pages ("Indian / Desi Restaurants in Edison, NJ"). A number fits in front of
 * each ("12 grocery stores").
 * Categories added later in the admin catalog fall back to their own label.
 */
const PLURALS: Record<string, string> = {
  restaurant: 'Indian / Desi Restaurants',
  quick_service: 'Takeout & quick service places',
  sweets_mithai: 'Sweet & snack shops',
  bakery_cafe: 'Bakeries & chai cafés',
  food_truck: 'Food trucks',
  catering: 'Caterers',
  tiffin_service: 'Tiffin services',
  grocery_store: 'Grocery stores',
  paan_shop: 'Paan shops',
  clothing_store: 'Clothing & ethnic wear stores',
  jewelry_store: 'Jewelry stores',
  pooja_samagri: 'Pooja & spiritual goods stores',
  books_media: 'Books, music & gift shops',
  home_decor: 'Home & décor stores',
  beauty_salon: 'Beauty salons',
  barber_shop: 'Barber shops',
  mehndi_artist: 'Mehndi & henna artists',
  tailoring: 'Tailors & alteration shops',
  event_planner: 'Event & wedding planners',
  photography: 'Photographers',
  videography: 'Videographers',
  dj_music: 'DJs, dhol players & bands',
  banquet_hall: 'Banquet & party halls',
  dance_studio: 'Dance & music classes',
  travel_agent: 'Travel agents',
  courier_delivery: 'Courier & parcel services',
  money_transfer: 'Money transfer & forex services',
  insurance: 'Insurance agents',
  laundry: 'Laundries & dry cleaners',
  auto_truck: 'Auto & truck repair shops',
  fitness_yoga: 'Yoga & fitness studios',
  other_service: 'Other local businesses',
  temple: 'Temples',
  gurdwara: 'Gurdwaras',
  pooja_services: 'Pandits & pooja services',
  community_org: 'Community organizations',
};

export function categoryPlural(id: string, label: string): string {
  return PLURALS[id] ?? label;
}

/**
 * A city + category page is worth indexing when it lists at least two places
 * and the city has more than one category (otherwise it repeats the city page).
 * scripts/build-data.mjs applies the same rule to the sitemap and prerendering.
 */
export function cityCategoryIndexable(count: number, cityCategoryCount: number): boolean {
  return count >= 2 && cityCategoryCount >= 2;
}

/** A category name inside a sentence: lowercase, but "Indian" and "Desi" keep their capital. */
export function inSentence(name: string): string {
  return name.toLowerCase().replace(/\b(indian|desi)\b/g, w => w[0].toUpperCase() + w.slice(1));
}

/** The same with "a" or "an" in front. */
export function withArticle(name: string): string {
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${inSentence(name)}`;
}
