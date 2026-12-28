import { ApiError, ApiService } from '../api/api.service';
import { OpeningHours, PublicBusiness } from '../models/directory.model';
import { ownPhotos } from '../util/entry.util';
import { ownScriptName, slugify, tidyCity, tidyName } from '../util/text.util';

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
  const a = d['address'] ?? {};
  const city = tidyCity(str(a.city));
  const state = str(a.state).toUpperCase();
  return {
    id: str(d['id']),
    slug,
    name: tidyName(str(d['name'])),
    nameNative: ownScriptName(str(d['nameNative']), str(d['name'])),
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
    claimable: d['claimable'] !== false,
    createdAt: millis(d['createdAt']),
    updatedAt: millis(d['updatedAt']),
    cityKey: `${state.toLowerCase()}/${slugify(city)}`,
  };
}
