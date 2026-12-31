/** A shopper's own profile. */
export interface Member {
  displayName: string;
  email: string;
  photoURL: string;
  savedIds: string[];
  homeCity: string;
  /** From here on: private, never on reviews or anywhere public. */
  phone: string;
  postalCode: string;
  /** YYYY-MM-DD */
  birthDate: string;
  workField: string;
  /** What they do, when workField is 'other'. */
  workOther: string;
}

/** The API knows the same ids. */
export const WORK_FIELDS: readonly { id: string; label: string }[] = [
  { id: 'trucking', label: 'Trucking' },
  { id: 'finance', label: 'Finance' },
  { id: 'retail_warehouse', label: 'Retail / Warehouse' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'catering_wedding', label: 'Catering / Wedding' },
  { id: 'other', label: 'Other' },
];

export interface Review {
  id: string;
  businessId: string;
  uid: string;
  displayName: string;
  rating: number;
  text: string;
  status: 'published' | 'hidden';
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type ReportReason = 'wrong_info' | 'closed' | 'duplicate' | 'not_south_asian' | 'other';

export const REPORT_REASONS: readonly { id: ReportReason; label: string }[] = [
  { id: 'wrong_info', label: 'Wrong phone, address or hours' },
  { id: 'closed', label: 'Permanently closed' },
  { id: 'duplicate', label: 'Listed twice' },
  { id: 'not_south_asian', label: 'No community connection' },
  { id: 'other', label: 'Something else' },
];
