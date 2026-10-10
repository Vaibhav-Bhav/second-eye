import type { Product, ProductVariant, ProductImage } from '@secondeye/types';

// ============================================================================
// Frontend fixture data — mirrors 0003_mock_catalog.sql exactly.
// Images use picsum.photos with the same seeds as the SQL.
// sellingPrice / mrp are pre-tax (schema-decisions #7).
// TODO: remove once GET /products is live.
// ============================================================================

const img = (seed: number) =>
  `https://picsum.photos/seed/${seed}/600/400`;

/* ------------------------------------------------------------------ */
/* Helper                                                              */
/* ------------------------------------------------------------------ */
interface ProductSeed {
  id: string;
  categoryId: string;
  brandId: string;
  modelNumber: string;
  productName: string;
  description: string;
  frameShape: string;
  frameMaterial: string;
  gender: 'Men' | 'Women' | 'Unisex' | 'Kids';
  isFeatured: boolean;
  variants: {
    id: string;
    color: string;
    frameSize: string | null;
    sku: string;
    sellingPrice: number;
    mrp: number;
    imgSeed: number;
  }[];
}

function buildProduct(seed: ProductSeed): Product {
  const variants: ProductVariant[] = seed.variants.map((v) => {
    const images: ProductImage[] = [
      { id: `${v.id}-img`, variantId: v.id, imageUrl: img(v.imgSeed), displayOrder: 1, isPrimary: true, altText: `${seed.productName} — ${v.color}` },
    ];
    return {
      id: v.id,
      productId: seed.id,
      color: v.color,
      frameSize: v.frameSize,
      sku: v.sku,
      sellingPrice: v.sellingPrice,
      mrp: v.mrp,
      isActive: true,
      averageRating: 0,
      reviewCount: 0,
      images,
    };
  });

  return {
    id: seed.id,
    categoryId: seed.categoryId,
    brandId: seed.brandId,
    modelNumber: seed.modelNumber,
    productName: seed.productName,
    description: seed.description,
    frameShape: seed.frameShape,
    frameMaterial: seed.frameMaterial,
    gender: seed.gender,
    isFeatured: seed.isFeatured,
    isActive: true,
    averageRating: 0,
    reviewCount: 0,
    variants,
  };
}

/* ------------------------------------------------------------------ */
/* Seed data — 1:1 with 0003_mock_catalog.sql (online products only)   */
/* ------------------------------------------------------------------ */

const seeds: ProductSeed[] = [
  // ── Eyeglasses ─────────────────────────────────────────────
  {
    id: 'prod-eg101', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-101', productName: 'Aviator Classic',
    description: 'Aviator eyeglasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Aviator', frameMaterial: 'Metal', gender: 'Men', isFeatured: true,
    variants: [
      { id: 'var-eg101-gun', color: 'Gunmetal', frameSize: 'Medium', sku: 'SE-EG-101-GUNMET', sellingPrice: 1999, mrp: 2499, imgSeed: 11 },
      { id: 'var-eg101-gld', color: 'Gold', frameSize: 'Medium', sku: 'SE-EG-101-GOLD', sellingPrice: 1999, mrp: 2499, imgSeed: 12 },
    ],
  },
  {
    id: 'prod-eg102', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-102', productName: 'Wayfarer Bold',
    description: 'Wayfarer eyeglasses in acetate. Placeholder description — replace with real copy.',
    frameShape: 'Wayfarer', frameMaterial: 'Acetate', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-eg102-blk', color: 'Black', frameSize: 'Medium', sku: 'SE-EG-102-BLACK', sellingPrice: 1799, mrp: 2199, imgSeed: 13 },
      { id: 'var-eg102-tor', color: 'Tortoise', frameSize: 'Medium', sku: 'SE-EG-102-TORTOI', sellingPrice: 1799, mrp: 2199, imgSeed: 14 },
    ],
  },
  {
    id: 'prod-eg103', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-103', productName: 'Round Vintage',
    description: 'Round eyeglasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Round', frameMaterial: 'Metal', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-eg103-slv', color: 'Silver', frameSize: 'Medium', sku: 'SE-EG-103-SILVER', sellingPrice: 1599, mrp: 1999, imgSeed: 15 },
      { id: 'var-eg103-rsg', color: 'Rose Gold', frameSize: 'Medium', sku: 'SE-EG-103-ROSEGO', sellingPrice: 1599, mrp: 1999, imgSeed: 16 },
    ],
  },
  {
    id: 'prod-eg104', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-104', productName: 'Cat Eye Elegance',
    description: 'Cat Eye eyeglasses in acetate. Placeholder description — replace with real copy.',
    frameShape: 'Cat Eye', frameMaterial: 'Acetate', gender: 'Women', isFeatured: false,
    variants: [
      { id: 'var-eg104-blk', color: 'Black', frameSize: 'Medium', sku: 'SE-EG-104-BLACK', sellingPrice: 1899, mrp: 2299, imgSeed: 17 },
      { id: 'var-eg104-pnk', color: 'Blush Pink', frameSize: 'Medium', sku: 'SE-EG-104-BLUSHP', sellingPrice: 1899, mrp: 2299, imgSeed: 18 },
    ],
  },
  {
    id: 'prod-eg105', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-105', productName: 'Rectangle Pro',
    description: 'Rectangle eyeglasses in tr90. Placeholder description — replace with real copy.',
    frameShape: 'Rectangle', frameMaterial: 'TR90', gender: 'Men', isFeatured: false,
    variants: [
      { id: 'var-eg105-mtb', color: 'Matte Black', frameSize: 'Medium', sku: 'SE-EG-105-MATTEB', sellingPrice: 1499, mrp: 1799, imgSeed: 19 },
      { id: 'var-eg105-nvy', color: 'Navy', frameSize: 'Medium', sku: 'SE-EG-105-NAVY', sellingPrice: 1499, mrp: 1799, imgSeed: 20 },
    ],
  },
  {
    id: 'prod-eg106', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-106', productName: 'Square Edge',
    description: 'Square eyeglasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Square', frameMaterial: 'Metal', gender: 'Men', isFeatured: true,
    variants: [
      { id: 'var-eg106-gun', color: 'Gunmetal', frameSize: 'Medium', sku: 'SE-EG-106-GUNMET', sellingPrice: 1699, mrp: 2099, imgSeed: 21 },
    ],
  },
  {
    id: 'prod-eg107', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-107', productName: 'Oval Soft',
    description: 'Oval eyeglasses in acetate. Placeholder description — replace with real copy.',
    frameShape: 'Oval', frameMaterial: 'Acetate', gender: 'Women', isFeatured: false,
    variants: [
      { id: 'var-eg107-brn', color: 'Brown', frameSize: 'Medium', sku: 'SE-EG-107-BROWN', sellingPrice: 1599, mrp: 1899, imgSeed: 22 },
      { id: 'var-eg107-gry', color: 'Grey', frameSize: 'Medium', sku: 'SE-EG-107-GREY', sellingPrice: 1599, mrp: 1899, imgSeed: 23 },
    ],
  },
  {
    id: 'prod-eg108', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-108', productName: 'Rimless Air',
    description: 'Rimless eyeglasses in titanium. Placeholder description — replace with real copy.',
    frameShape: 'Rimless', frameMaterial: 'Titanium', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-eg108-slv', color: 'Silver', frameSize: 'Medium', sku: 'SE-EG-108-SILVER', sellingPrice: 2799, mrp: 3299, imgSeed: 24 },
    ],
  },
  {
    id: 'prod-eg109', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-109', productName: 'Kids Flex Round',
    description: 'Round eyeglasses in tr90. Placeholder description — replace with real copy.',
    frameShape: 'Round', frameMaterial: 'TR90', gender: 'Kids', isFeatured: false,
    variants: [
      { id: 'var-eg109-blu', color: 'Blue', frameSize: 'Medium', sku: 'SE-EG-109-BLUE', sellingPrice: 999, mrp: 1299, imgSeed: 25 },
      { id: 'var-eg109-pnk', color: 'Pink', frameSize: 'Medium', sku: 'SE-EG-109-PINK', sellingPrice: 999, mrp: 1299, imgSeed: 26 },
    ],
  },
  {
    id: 'prod-eg110', categoryId: 'cat-eyeglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-EG-110', productName: 'Half Rim Classic',
    description: 'Rectangle eyeglasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Rectangle', frameMaterial: 'Metal', gender: 'Men', isFeatured: false,
    variants: [
      { id: 'var-eg110-brz', color: 'Bronze', frameSize: 'Medium', sku: 'SE-EG-110-BRONZE', sellingPrice: 1999, mrp: 2399, imgSeed: 27 },
    ],
  },

  // ── Sunglasses ─────────────────────────────────────────────
  {
    id: 'prod-sg201', categoryId: 'cat-sunglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-SG-201', productName: 'Sun Aviator UV',
    description: 'Aviator sunglasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Aviator', frameMaterial: 'Metal', gender: 'Men', isFeatured: true,
    variants: [
      { id: 'var-sg201-bg', color: 'Black/Grey', frameSize: 'Medium', sku: 'SE-SG-201-BLACKG', sellingPrice: 1599, mrp: 1999, imgSeed: 28 },
      { id: 'var-sg201-gb', color: 'Gold/Brown', frameSize: 'Medium', sku: 'SE-SG-201-GOLDBR', sellingPrice: 1599, mrp: 1999, imgSeed: 29 },
    ],
  },
  {
    id: 'prod-sg202', categoryId: 'cat-sunglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-SG-202', productName: 'Sun Wayfarer Polarized',
    description: 'Wayfarer sunglasses in acetate. Placeholder description — replace with real copy.',
    frameShape: 'Wayfarer', frameMaterial: 'Acetate', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-sg202-blk', color: 'Black', frameSize: 'Medium', sku: 'SE-SG-202-BLACK', sellingPrice: 1899, mrp: 2299, imgSeed: 30 },
      { id: 'var-sg202-tor', color: 'Tortoise', frameSize: 'Medium', sku: 'SE-SG-202-TORTOI', sellingPrice: 1899, mrp: 2299, imgSeed: 31 },
    ],
  },
  {
    id: 'prod-sg203', categoryId: 'cat-sunglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-SG-203', productName: 'Sun Round Retro',
    description: 'Round sunglasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Round', frameMaterial: 'Metal', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-sg203-gg', color: 'Gold/Green', frameSize: 'Medium', sku: 'SE-SG-203-GOLDGR', sellingPrice: 1499, mrp: 1799, imgSeed: 32 },
    ],
  },
  {
    id: 'prod-sg204', categoryId: 'cat-sunglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-SG-204', productName: 'Sun Sport Wrap',
    description: 'Sports sunglasses in tr90. Placeholder description — replace with real copy.',
    frameShape: 'Sports', frameMaterial: 'TR90', gender: 'Men', isFeatured: false,
    variants: [
      { id: 'var-sg204-br', color: 'Black/Red', frameSize: 'Medium', sku: 'SE-SG-204-BLACKR', sellingPrice: 1399, mrp: 1699, imgSeed: 33 },
      { id: 'var-sg204-gb', color: 'Grey/Blue', frameSize: 'Medium', sku: 'SE-SG-204-GREYBL', sellingPrice: 1399, mrp: 1699, imgSeed: 34 },
    ],
  },
  {
    id: 'prod-sg205', categoryId: 'cat-sunglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-SG-205', productName: 'Sun Cat Eye Glam',
    description: 'Cat Eye sunglasses in acetate. Placeholder description — replace with real copy.',
    frameShape: 'Cat Eye', frameMaterial: 'Acetate', gender: 'Women', isFeatured: false,
    variants: [
      { id: 'var-sg205-blk', color: 'Black', frameSize: 'Medium', sku: 'SE-SG-205-BLACK', sellingPrice: 1599, mrp: 1899, imgSeed: 35 },
      { id: 'var-sg205-leo', color: 'Leopard', frameSize: 'Medium', sku: 'SE-SG-205-LEOPAR', sellingPrice: 1599, mrp: 1899, imgSeed: 36 },
    ],
  },
  {
    id: 'prod-sg206', categoryId: 'cat-sunglasses', brandId: 'brand-secondeye',
    modelNumber: 'SE-SG-206', productName: 'Sun Kids Wrap',
    description: 'Sports sunglasses in tr90. Placeholder description — replace with real copy.',
    frameShape: 'Sports', frameMaterial: 'TR90', gender: 'Kids', isFeatured: true,
    variants: [
      { id: 'var-sg206-blu', color: 'Blue', frameSize: 'Medium', sku: 'SE-SG-206-BLUE', sellingPrice: 699, mrp: 899, imgSeed: 37 },
    ],
  },

  // ── Computer Glasses ───────────────────────────────────────
  {
    id: 'prod-cg301', categoryId: 'cat-computer', brandId: 'brand-secondeye',
    modelNumber: 'SE-CG-301', productName: 'CompuGlare Rectangle',
    description: 'Rectangle computer glasses in tr90. Placeholder description — replace with real copy.',
    frameShape: 'Rectangle', frameMaterial: 'TR90', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-cg301-blk', color: 'Black', frameSize: 'Medium', sku: 'SE-CG-301-BLACK', sellingPrice: 1199, mrp: 1499, imgSeed: 38 },
      { id: 'var-cg301-gry', color: 'Grey', frameSize: 'Medium', sku: 'SE-CG-301-GREY', sellingPrice: 1199, mrp: 1499, imgSeed: 39 },
    ],
  },
  {
    id: 'prod-cg302', categoryId: 'cat-computer', brandId: 'brand-secondeye',
    modelNumber: 'SE-CG-302', productName: 'CompuGlare Round',
    description: 'Round computer glasses in acetate. Placeholder description — replace with real copy.',
    frameShape: 'Round', frameMaterial: 'Acetate', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-cg302-tor', color: 'Tortoise', frameSize: 'Medium', sku: 'SE-CG-302-TORTOI', sellingPrice: 1299, mrp: 1599, imgSeed: 40 },
    ],
  },
  {
    id: 'prod-cg303', categoryId: 'cat-computer', brandId: 'brand-secondeye',
    modelNumber: 'SE-CG-303', productName: 'CompuGlare Square Zero-Power',
    description: 'Square computer glasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Square', frameMaterial: 'Metal', gender: 'Men', isFeatured: false,
    variants: [
      { id: 'var-cg303-gun', color: 'Gunmetal', frameSize: 'Medium', sku: 'SE-CG-303-GUNMET', sellingPrice: 1399, mrp: 1699, imgSeed: 41 },
    ],
  },

  // ── Reading Glasses ────────────────────────────────────────
  {
    id: 'prod-rg401', categoryId: 'cat-reading', brandId: 'brand-secondeye',
    modelNumber: 'SE-RG-401', productName: 'Read Easy Rectangle',
    description: 'Rectangle reading glasses in plastic. Placeholder description — replace with real copy.',
    frameShape: 'Rectangle', frameMaterial: 'Plastic', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-rg401-blk', color: 'Black', frameSize: 'Medium', sku: 'SE-RG-401-BLACK', sellingPrice: 599, mrp: 799, imgSeed: 42 },
      { id: 'var-rg401-brn', color: 'Brown', frameSize: 'Medium', sku: 'SE-RG-401-BROWN', sellingPrice: 599, mrp: 799, imgSeed: 43 },
    ],
  },
  {
    id: 'prod-rg402', categoryId: 'cat-reading', brandId: 'brand-secondeye',
    modelNumber: 'SE-RG-402', productName: 'Read Easy Round',
    description: 'Round reading glasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Round', frameMaterial: 'Metal', gender: 'Unisex', isFeatured: true,
    variants: [
      { id: 'var-rg402-slv', color: 'Silver', frameSize: 'Medium', sku: 'SE-RG-402-SILVER', sellingPrice: 699, mrp: 899, imgSeed: 44 },
    ],
  },
  {
    id: 'prod-rg403', categoryId: 'cat-reading', brandId: 'brand-secondeye',
    modelNumber: 'SE-RG-403', productName: 'Read Easy Foldable',
    description: 'Rectangle reading glasses in metal. Placeholder description — replace with real copy.',
    frameShape: 'Rectangle', frameMaterial: 'Metal', gender: 'Unisex', isFeatured: false,
    variants: [
      { id: 'var-rg403-gun', color: 'Gunmetal', frameSize: 'Medium', sku: 'SE-RG-403-GUNMET', sellingPrice: 999, mrp: 1199, imgSeed: 45 },
    ],
  },
];

// TODO: remove once GET /products is live
export const fixtureProducts: Product[] = seeds.map(buildProduct);

/** Lookup helper */
export function getFixtureProduct(id: string): Product | undefined {
  return fixtureProducts.find((p) => p.id === id);
}

/** Get primary image URL for a product (first variant, primary image) */
export function getProductPrimaryImage(product: Product): string {
  const firstVariant = product.variants?.[0];
  const primaryImg = firstVariant?.images?.find((i: any) => i.isPrimary);
  return primaryImg?.imageUrl ?? firstVariant?.images?.[0]?.imageUrl ?? 'https://picsum.photos/seed/0/600/400';
}
