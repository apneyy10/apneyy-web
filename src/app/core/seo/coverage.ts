import { SITE } from '../../../environments/site.generated';

/** Where Apneyy has listings, for copy and meta text: "the US", or "the US and Canada" once Canadian listings exist. */
export const COVERAGE: string = (SITE as { canada?: boolean }).canada ? 'the US and Canada' : 'the US';
export const HAS_CANADA: boolean = !!(SITE as { canada?: boolean }).canada;
