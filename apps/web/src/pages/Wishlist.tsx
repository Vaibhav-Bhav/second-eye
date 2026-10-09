import { useState } from 'react';
import { Link } from 'react-router';
import { Heart } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';
import ProductCard from '../components/product/ProductCard';
import type { UIProduct } from '../types/ui-product';

export default function Wishlist() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: wishlistItems = [], isLoading } = useQuery({
    queryKey: ['wishlist', user?.id],
    queryFn: async () => {
      if (!user) return [];
      try {
        const res = await apiClient.get<any[]>('/wishlist');
        const rawItems = Array.isArray(res) ? res : (res as any)?.data || [];
        return rawItems;
      } catch (err) {
        console.warn('API wishlist fetch failed, falling back to Supabase:', err);
        const { data, error } = await supabase
          .from('wishlists')
          .select(`
            id,
            variant_id,
            product_variants (
              id,
              product_id,
              color,
              frame_size,
              sku,
              selling_price,
              mrp,
              is_active,
              products (
                id,
                product_name,
                model_number,
                description,
                frame_shape,
                gender,
                brand_id,
                category_id,
                is_featured,
                average_rating,
                review_count,
                is_active
              ),
              product_images (
                id,
                image_url,
                is_primary,
                display_order,
                alt_text
              )
            )
          `)
          .eq('user_id', user.id);

        if (error) throw error;
        return data || [];
      }
    },
    enabled: !!user,
  });

  const [hiddenItems, setHiddenItems] = useState<string[]>([]);

  const handleRemoveFromWishlist = async (targetId: string) => {
    setHiddenItems(prev => [...prev, targetId]);
    try {
      await apiClient.delete(`/wishlist/${targetId}`);
    } catch (err) {
      console.warn('API removal failed, trying supabase:', err);
      await supabase.from('wishlists').delete().or(`variant_id.eq.${targetId},id.eq.${targetId}`);
    }

    // Invalidate both caches so the wishlist page re-fetches and navbar badge updates immediately
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
      queryClient.invalidateQueries({ queryKey: ['wishlistIds'] }),
      queryClient.invalidateQueries({ queryKey: ['wishlist-ids'] }),
    ]);
  };

  // Map raw wishlist items into UIProduct with accurate prices & variants
  const mappedWishlist = wishlistItems
    .map((item: any) => {
      const variant = Array.isArray(item.product_variants)
        ? item.product_variants[0]
        : (item.product_variants || item.product_variant || {});
      const productData = Array.isArray(variant?.products)
        ? variant.products[0]
        : (variant?.products || item.product || {});

      const variantId = item.variant_id || variant?.id || item.product_variant?.id;
      const productId = productData?.id || item.product_id || item.product?.id || variant?.product_id;
      const sellingPrice = Number(variant?.selling_price ?? item.product_variant?.selling_price ?? item.product?.price ?? productData?.price ?? 0);
      const mrp = Number(variant?.mrp ?? item.product_variant?.mrp ?? item.product?.mrp ?? productData?.mrp ?? sellingPrice);
      const images = variant?.product_images || item.product_variant?.images || item.product?.images || [];
      const primaryImg = images.find((img: any) => img.is_primary || img.isPrimary)?.image_url ||
        images[0]?.image_url || images[0]?.imageUrl || images[0] ||
        'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';

      const formattedProduct: UIProduct = {
        id: productId,
        name: productData.product_name || productData.name || item.product?.product_name || 'Eyewear Frame',
        brand: 'SecondEye',
        price: sellingPrice,
        originalPrice: mrp,
        discount: mrp > sellingPrice ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0,
        rating: Number(productData.average_rating || 4.5),
        reviewCount: Number(productData.review_count || 12),
        frameWidth: variant.frame_size || '135mm',
        faceWidth: 'Medium',
        colors: variant.color ? [variant.color] : ['Black'],
        category: productData.category || 'Eyeglasses',
        gender: productData.gender || 'Unisex',
        shape: productData.frame_shape || 'Square',
        tags: productData.is_featured ? ['Bestseller'] : [],
        imageUrl: typeof primaryImg === 'string' ? primaryImg : (primaryImg?.imageUrl || primaryImg?.image_url),
        _raw: {
          ...productData,
          variants: [variant],
          product_variants: [variant],
        },
        defaultVariantId: variantId,
      };

      return {
        wishlistId: item.id,
        variantId,
        productId,
        product: formattedProduct,
      };
    })
    .filter((entry: any) => Boolean(entry.product.id));

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <Heart className="mx-auto mb-4 h-16 w-16 text-neutral-300" />
        <h1 className="font-display text-2xl font-bold text-primary mb-2">Sign in to view Wishlist</h1>
        <p className="text-neutral-600 mb-6">Save your favorite frames to view them later.</p>
        <Link to="/login?redirect=/wishlist" className="btn-primary px-8">SIGN IN</Link>
      </div>
    );
  }

  const visibleItems = mappedWishlist.filter(
    (item: any) => !hiddenItems.includes(item.variantId) && !hiddenItems.includes(item.wishlistId) && !hiddenItems.includes(item.productId)
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-white min-h-[70vh]">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Wishlist</h1>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-[3/4] w-full animate-pulse rounded-2xl bg-neutral-300/30" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-cream-border bg-cream-surface py-20 px-4 text-center shadow-sm">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/5">
            <Heart className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-neutral-900 mb-2">Your wishlist is empty</h2>
          <p className="text-sm text-neutral-600 mb-8 max-w-md">
            Found something you like? Tap the heart icon next to the item to add it to your wishlist.
          </p>
          <Link to="/products" className="btn-primary px-8">CONTINUE SHOPPING</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {visibleItems.map((item: any) => (
            <ProductCard 
              key={item.wishlistId || item.variantId || item.productId} 
              product={item.product} 
              isWishlistedProp={true}
              onRemoveFromWishlist={() => handleRemoveFromWishlist(item.variantId || item.wishlistId)}
              onWishlistToggle={() => handleRemoveFromWishlist(item.variantId || item.wishlistId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}