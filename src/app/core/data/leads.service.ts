import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

export type LeadKind = 'call' | 'directions' | 'website' | 'order' | 'email';

/** Tells the API that a shopper went on to contact a business. The support portal shows the counts. */
@Injectable({ providedIn: 'root' })
export class LeadsService {
  /** Never waits and never fails: the link opens either way. */
  count(businessId: string, kind: LeadKind): void {
    // keepalive lets it finish while the page goes to the background. Without a content type the browser asks no permission first.
    fetch(`${environment.apiUrl}/public/businesses/${encodeURIComponent(businessId)}/lead`, { method: 'POST', body: JSON.stringify({ kind }), keepalive: true }).catch(() => undefined);
  }
}
