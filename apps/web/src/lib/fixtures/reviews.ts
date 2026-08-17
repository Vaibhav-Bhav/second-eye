import type { ProductReview } from '@secondeye/types';

// TODO: remove once GET /reviews/product/:variantId is live
// Variant IDs reference the new seed-aligned fixture products
export const fixtureReviews: ProductReview[] = [
  // Aviator Classic (prod-eg101)
  { id: 'rev-1', productVariantId: 'var-eg101-gun', userId: 'user-fix-1', orderId: 'ord-fix-1', rating: 5, comment: 'Excellent metal build. Gunmetal finish looks premium in person.', images: [], isApproved: true, createdAt: '2025-12-15T10:30:00Z' },
  { id: 'rev-2', productVariantId: 'var-eg101-gun', userId: 'user-fix-2', orderId: 'ord-fix-2', rating: 4, comment: 'Very comfortable. Nose pads could be slightly softer though.', images: [], isApproved: true, createdAt: '2025-11-28T14:45:00Z' },
  { id: 'rev-3', productVariantId: 'var-eg101-gld', userId: 'user-fix-3', orderId: 'ord-fix-3', rating: 5, comment: 'Gold finish is absolutely stunning — got many compliments!', images: [], isApproved: true, createdAt: '2025-10-20T09:15:00Z' },

  // Wayfarer Bold (prod-eg102)
  { id: 'rev-4', productVariantId: 'var-eg102-blk', userId: 'user-fix-4', orderId: 'ord-fix-4', rating: 4, comment: 'Classic wayfarer shape. Acetate feels sturdy.', images: [], isApproved: true, createdAt: '2025-09-10T16:30:00Z' },

  // Cat Eye Elegance (prod-eg104)
  { id: 'rev-5', productVariantId: 'var-eg104-blk', userId: 'user-fix-5', orderId: 'ord-fix-5', rating: 5, comment: 'Beautiful cat eye frames. Perfect for office wear.', images: [], isApproved: true, createdAt: '2025-12-10T13:45:00Z' },
  { id: 'rev-6', productVariantId: 'var-eg104-pnk', userId: 'user-fix-6', orderId: 'ord-fix-6', rating: 5, comment: 'Blush pink is so chic! Love these frames.', images: [], isApproved: true, createdAt: '2025-11-22T10:30:00Z' },

  // Sun Aviator UV (prod-sg201)
  { id: 'rev-7', productVariantId: 'var-sg201-bg', userId: 'user-fix-1', orderId: 'ord-fix-7', rating: 5, comment: 'Best aviator sunglasses in this price range. Polarized lenses are crystal clear.', images: [], isApproved: true, createdAt: '2025-12-20T09:00:00Z' },
  { id: 'rev-8', productVariantId: 'var-sg201-gb', userId: 'user-fix-2', orderId: 'ord-fix-8', rating: 4, comment: 'Gold frame looks classy. Brown lenses are good for driving.', images: [], isApproved: true, createdAt: '2025-11-30T17:15:00Z' },

  // CompuGlare Rectangle (prod-cg301)
  { id: 'rev-9', productVariantId: 'var-cg301-blk', userId: 'user-fix-3', orderId: 'ord-fix-9', rating: 5, comment: 'Eye strain reduced significantly. A must for WFH setups.', images: [], isApproved: true, createdAt: '2025-12-18T14:00:00Z' },
  { id: 'rev-10', productVariantId: 'var-cg301-gry', userId: 'user-fix-4', orderId: 'ord-fix-10', rating: 4, comment: 'Grey frame is subtle. Blue light blocking works well.', images: [], isApproved: true, createdAt: '2025-11-10T11:30:00Z' },

  // Read Easy Rectangle (prod-rg401)
  { id: 'rev-11', productVariantId: 'var-rg401-blk', userId: 'user-fix-5', orderId: 'ord-fix-11', rating: 4, comment: 'Great value for money reading glasses. Very lightweight.', images: [], isApproved: true, createdAt: '2025-12-05T12:00:00Z' },

  // Square Edge (prod-eg106)
  { id: 'rev-12', productVariantId: 'var-eg106-gun', userId: 'user-fix-6', orderId: 'ord-fix-12', rating: 4, comment: 'Solid square frames. Good for wider faces.', images: [], isApproved: true, createdAt: '2025-10-25T16:45:00Z' },

  // Rimless Air (prod-eg108)
  { id: 'rev-13', productVariantId: 'var-eg108-slv', userId: 'user-fix-7', orderId: 'ord-fix-13', rating: 5, comment: 'Incredibly light titanium. You forget you are wearing them.', images: [], isApproved: true, createdAt: '2025-12-01T11:00:00Z' },

  // Sun Cat Eye Glam (prod-sg205)
  { id: 'rev-14', productVariantId: 'var-sg205-blk', userId: 'user-fix-6', orderId: 'ord-fix-14', rating: 4, comment: 'Stylish sunglasses. Great for summer outings.', images: [], isApproved: true, createdAt: '2025-11-15T08:20:00Z' },

  // Kids Flex Round (prod-eg109)
  { id: 'rev-15', productVariantId: 'var-eg109-blu', userId: 'user-fix-7', orderId: 'ord-fix-15', rating: 5, comment: 'Perfect for my 8-year-old. Very flexible and durable.', images: [], isApproved: true, createdAt: '2026-01-02T10:00:00Z' },
];

/** Fixture user names for display */
export const fixtureReviewUsers: Record<string, string> = {
  'user-fix-1': 'Arjun Patel',
  'user-fix-2': 'Priya Sharma',
  'user-fix-3': 'Kavitha Nair',
  'user-fix-4': 'Rohit Gupta',
  'user-fix-5': 'Sneha Reddy',
  'user-fix-6': 'Ananya Singh',
  'user-fix-7': 'Vikram Joshi',
};

/** Get reviews for a specific variant */
export function getFixtureReviewsForVariant(variantId: string): ProductReview[] {
  return fixtureReviews.filter((r) => r.productVariantId === variantId);
}

/** Get reviews for all variants of a product */
export function getFixtureReviewsForProduct(variantIds: string[]): ProductReview[] {
  return fixtureReviews.filter((r) => variantIds.includes(r.productVariantId));
}
