export const mapToUIProduct = (p: any): any => {
  const variants = p.variants || [];
  const firstVariant = variants.find((v: any) => v.isActive) || variants[0] || {};
  const images = firstVariant.images || [];
  const primaryImg = images.find((i: any) => i.isPrimary)?.imageUrl || images[0]?.imageUrl || 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';
  const price = firstVariant.sellingPrice || 0;
  const originalPrice = firstVariant.mrp || 0;
  return {
    id: p.id,
    name: p.productName || p.name,
    brand: 'SecondEye',
    price,
    originalPrice,
    discount: originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0,
    rating: Number(p.averageRating || p.average_rating || 0),
    reviewCount: Number(p.reviewCount || p.review_count || 0),
    frameWidth: firstVariant.frameSize || '135mm',
    faceWidth: 'Medium',
    colors: [...new Set(variants.map((v: any) => v.color).filter(Boolean))],
    category: p.category || 'Category',
    gender: p.gender || 'Unisex',
    shape: p.frameShape || 'SQUARE',
    tags: p.isFeatured ? ['Bestseller'] : [],
    imageUrl: primaryImg,
    _raw: p,
    defaultVariantId: firstVariant.id
  };
};
