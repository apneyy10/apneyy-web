import { Injectable, inject } from '@angular/core';
import { ApiService } from '../api/api.service';
import { ReportReason, Review } from '../models/member.model';

export interface ReviewPage {
  items: Review[];
  cursor: string | null;
}

type Row = Omit<Review, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt?: string };

const toReview = (r: Row): Review => ({ ...r, createdAt: new Date(r.createdAt), updatedAt: r.updatedAt ? new Date(r.updatedAt) : null });

/** Reviews and problem reports. Reviews load a page at a time, when the section scrolls into view. */
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly api = inject(ApiService);

  async summary(businessId: string): Promise<{ count: number; average: number }> {
    return this.api.get(`/public/businesses/${encodeURIComponent(businessId)}/rating`);
  }

  async page(businessId: string, cursor: string | null, limit: number): Promise<ReviewPage> {
    const page = await this.api.get<{ items: Row[]; cursor: string | null }>(`/public/businesses/${encodeURIComponent(businessId)}/reviews`, { cursor, limit });
    return { items: page.items.map(toReview), cursor: page.cursor };
  }

  /** The signed-in shopper's own review of this business, if any. */
  async mine(businessId: string): Promise<Review | null> {
    const { review } = await this.api.get<{ review: Row | null }>(`/me/reviews/${encodeURIComponent(businessId)}`);
    return review ? toReview(review) : null;
  }

  /** Writes or edits their one review of this business. */
  async save(businessId: string, rating: number, text: string): Promise<Review> {
    return toReview(await this.api.put<Row>(`/me/reviews/${encodeURIComponent(businessId)}`, { rating, text }));
  }

  async report(businessId: string, reason: ReportReason, details: string): Promise<void> {
    await this.api.post('/me/reports', { businessId, reason, details });
  }
}
