/**
 * Shapes of the static JSON written by scripts/build-data.mjs.
 * The full record's shape lives in apneyy-api (domain/types.ts); these are
 * the public, trimmed versions of it.
 */

export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface TimeRange {
  open: string; // HH:mm
  close: string; // HH:mm
}

export interface DayHours {
  isOpen: boolean;
  ranges: TimeRange[];
}

export type OpeningHours = Record<Weekday, DayHours>;

/** From published Apneyy reviews only. */
export interface Rating {
  average: number;
  count: number;
}

/** Compact card used by search, lists and carousels. */
export interface DirectoryEntry {
  id: string;
  slug: string;
  name: string;
  nameNative: string;
  category: string;
  /** Up to 3 more categories the business is also listed under. */
  extraCategories: string[];
  city: string;
  state: string;
  postalCode: string;
  cityKey: string; // "nj/edison"
  /** Street line. Empty when the business hides its address. */
  street: string;
  phone: string;
  /** Null when nobody has reviewed it; missing when we don't know. */
  rating?: Rating | null;
  tags: string[];
  languages: string[];
  dietary: string[];
  cuisines: string[];
  services: string[];
  connections: string[];
  priceRange: string;
  photo: string;
  logo: string;
  summary: string;
  hours: OpeningHours | null;
  timezone: string;
  lat: number | null;
  lng: number | null;
  createdAt: number;
  /** Nobody manages it yet, so its owner can ask to. */
  claimable: boolean;
}

export interface FeaturedItem {
  name: string;
  price: string;
  description: string;
  isVeg: boolean;
}

/** Everything shown on a business page. */
export interface PublicBusiness {
  id: string;
  slug: string;
  name: string;
  nameNative: string;
  category: string;
  additionalCategories: string[];
  connections: string[];
  cuisines: string[];
  dietary: string[];
  services: string[];
  amenities: string[];
  tags: string[];
  languages: string[];
  /** One line the owner wrote in another language they serve customers in. */
  languageLine: { language: string; text: string; english: string } | null;
  description: string;
  phone: string;
  phoneDisplay: string;
  email: string;
  website: string;
  menuUrl: string;
  orderingLinks: Partial<Record<'doordash' | 'ubereats' | 'grubhub' | 'direct', string>>;
  socialLinks: Partial<Record<'instagram' | 'facebook' | 'yelp' | 'googleMaps', string>>;
  /** Service-area business: no street address, only city and service area. */
  hideAddress: boolean;
  serviceArea: string;
  address: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    timezone: string;
    lat: number | null;
    lng: number | null;
  };
  openingHours: OpeningHours | null;
  priceRange: string;
  paymentMethods: string[];
  featuredItems: FeaturedItem[];
  photos: string[];
  logo: string;
  licenseNumber: string;
  /** Nobody manages it yet, so its owner can ask to. */
  claimable: boolean;
  createdAt: number;
  updatedAt: number;
  /** As of the last build. Null when nobody has reviewed it; missing when we don't know. */
  rating?: Rating | null;
  cityKey: string;
}

export interface CitySummary {
  key: string;
  city: string;
  state: string;
  count: number;
}

export interface HomeData {
  generatedAt: string;
  sample: boolean;
  total: number;
  newest: DirectoryEntry[];
  cities: CitySummary[];
  cityCount: number;
  categoryCounts: Record<string, number>;
  languageCounts: Record<string, number>;
}

export interface BusinessData {
  business: PublicBusiness;
  similar: DirectoryEntry[];
  sample: boolean;
}

export interface CategoryData {
  id: string;
  /** Listings in the whole category. Older files lack it; then it is entries.length. */
  total?: number;
  /** Number of data files; entries holds only the first. The rest are category/<id>/<n>.json. */
  pages?: number;
  /** Lengths of the stretches of listings that rank the same, for takeTurns(). Covers all data files. */
  ties?: number[];
  entries: DirectoryEntry[];
  cities: CitySummary[];
  sample: boolean;
}

/** Another city, with how many listings of a category it has and how far away it is. */
export interface NearbyCity extends CitySummary {
  miles: number;
}

export interface CityData {
  city: string;
  state: string;
  key: string;
  categoryCounts: Record<string, number>;
  /** Per category, the closest cities that have a page for it too. Older files lack it. */
  near?: Record<string, NearbyCity[]>;
  /** Lengths of the stretches of listings that rank the same, for takeTurns(). */
  ties?: number[];
  entries: DirectoryEntry[];
  sample: boolean;
}

/** Admin-managed category list (categories/catalog). */
export interface CatalogItem {
  id: string;
  label: string;
  icon?: string;
  group: string;
  suggestedTags?: string[];
  requiresLicense?: boolean;
  active?: boolean;
}
