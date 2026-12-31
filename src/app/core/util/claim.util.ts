import { environment } from '../../../environments/environment';

/** Where an owner asks to take over a listing, on the business site. */
export const claimUrl = (id: string): string => `${environment.businessPortalUrl}claim/${encodeURIComponent(id)}/`;
