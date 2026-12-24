import { ApiError, ApiService } from '../api/api.service';
import { DirectoryEntry, OpeningHours, PublicBusiness } from '../models/directory.model';
import { ownPhotos } from '../util/entry.util';
import { slugify } from '../util/text.util';

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : []);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const millis = (v: unknown) => (typeof v === 'string' ? Date.parse(v) || 0 : 0);

/**
 * A listing approved after the last site build isn't in the static snapshot yet.
 * Fetch it from the API so its link works right away.
 */
export async function fetchLiveBusiness(api: ApiService, slug: string): Promise<PublicBusiness | null> {
  let d: Record<string, any>;
  try {
    d = await api.get(`/public/businesses/by-slug/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
  return { ...fromApiListing(d), slug };
}

/** A listing as the API sends it, in the shape the pages use. */
export function fromApiListing(d: Record<string, any>): PublicBusiness {
  const a = d['address'] ?? {};
  const city = str(a.city);
  const state = str(a.state).toUpperCase();
  return {
    id: str(d['id']),
    slug: str(d['slug']),
    name: str(d['name']),
    nameNative: str(d['nameNative']),
    category: str(d['category']) || 'other_service',
    additionalCategories: arr(d['additionalCategories']).slice(0, 3),
    connections: arr(d['indianConnection']),
    cuisines: arr(d['cuisines']),
    dietary: arr(d['dietary']),
    services: arr(d['services']),
    amenities: arr(d['amenities']),
    tags: arr(d['tags']),
    languages: arr(d['languagesSpoken']),
    languageLine:
      d['languageLine'] && str(d['languageLine'].text) && str(d['languageLine'].language)
        ? { language: str(d['languageLine'].language), text: str(d['languageLine'].text), english: str(d['languageLine'].english) }
        : null,
    description: str(d['description']),
    phone: str(d['phone']),
    phoneDisplay: str(d['phoneDisplay']) || str(d['phone']),
    email: str(d['email']),
    website: str(d['website']),
    menuUrl: str(d['menuUrl']),
    orderingLinks: d['orderingLinks'] ?? {},
    socialLinks: d['socialLinks'] ?? {},
    hideAddress: d['hideAddress'] === true,
    serviceArea: d['hideAddress'] === true ? str(d['serviceArea']) : '',
    address: {
      line1: d['hideAddress'] === true ? '' : str(a.line1),
      line2: d['hideAddress'] === true ? '' : str(a.line2),
      city,
      state,
      postalCode: str(a.postalCode),
      timezone: str(a.timezone) || 'America/New_York',
      lat: num(a.lat),
      lng: num(a.lng),
    },
    openingHours: (d['openingHours'] as OpeningHours) ?? null,
    priceRange: str(d['priceRange']),
    paymentMethods: arr(d['paymentMethods']),
    featuredItems: Array.isArray(d['featuredItems']) ? d['featuredItems'] : [],
    photos: ownPhotos(arr(d['photos'])),
    logo: str(d['logo']),
    licenseNumber: str(d['licenseNumber']),
    indexable: d['indexable'] !== false,
    claimable: d['claimable'] !== false,
    createdAt: millis(d['createdAt']),
    updatedAt: millis(d['updatedAt']),
    cityKey: `${state.toLowerCase()}/${slugify(city)}`,
  };
}

/** The compact card shape of a full listing. */
export function toEntry(b: PublicBusiness): DirectoryEntry {
  return {
    id: b.id, slug: b.slug, name: b.name, nameNative: b.nameNative, category: b.category, extraCategories: b.additionalCategories, city: b.address.city, state: b.address.state,
    postalCode: b.address.postalCode, cityKey: b.cityKey, tags: b.tags.slice(0, 8), languages: b.languages, dietary: b.dietary, cuisines: b.cuisines,
    services: b.services, connections: b.connections, priceRange: b.priceRange, photo: b.photos[0] || '', logo: b.logo, summary: b.description.slice(0, 160),
    hours: b.openingHours, timezone: b.address.timezone, lat: b.address.lat, lng: b.address.lng, createdAt: b.createdAt,
  };
}
