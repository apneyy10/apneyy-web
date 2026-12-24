import type { DirectoryEntry, PublicBusiness } from '../src/app/core/models/directory.model';

export function slugify(s: unknown): string;
export function tidyCity(s: unknown): string;
/** `raw` is a listing as the API sends it. */
export function toPublicBusiness(raw: object): PublicBusiness;
export function toEntry(b: PublicBusiness): DirectoryEntry;
export function compact(e: Partial<DirectoryEntry>): Partial<DirectoryEntry>;
export function similarTo(b: PublicBusiness, entries: DirectoryEntry[]): DirectoryEntry[];
