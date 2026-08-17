// Barrel export for all fixture data.
// TODO: remove this entire directory once all API endpoints are live.

export { fixtureCategories } from './categories';
export { fixtureBrands } from './brands';
export { fixtureBranches } from './branches';
export { fixtureProducts, getFixtureProduct, getProductPrimaryImage } from './products';
export { fixtureReviews, fixtureReviewUsers, getFixtureReviewsForVariant, getFixtureReviewsForProduct } from './reviews';
export { fixtureOrders, fixtureAddresses } from './orders';

import type { LensOption } from '@secondeye/types';

// Matches seed data from supabase/seed/0001_seed.sql
// TODO: remove once a lens-options endpoint exists
export const fixtureLensOptions: LensOption[] = [
  { id: 'lens-sv', lensName: 'Single Vision', description: 'Standard single vision lens', additionalPrice: 0, isActive: true },
  { id: 'lens-prog', lensName: 'Progressive', description: 'Progressive multifocal lens', additionalPrice: 0, isActive: true },
  { id: 'lens-bc', lensName: 'Blue Cut', description: 'Blue light filtering coating', additionalPrice: 0, isActive: true },
  { id: 'lens-photo', lensName: 'Photochromic', description: 'Light-adaptive tinted lens', additionalPrice: 0, isActive: true },
];
