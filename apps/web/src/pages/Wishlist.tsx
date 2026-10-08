import { useState } from 'react';
import { Link } from 'react-router';
import { Heart } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import ProductCard from '../components/product/ProductCard';
import type { Product } from '@secondeye/types';
import { mapToUIProduct } from '../lib/mappers';

export default function Wishlist() {
  const { user } = useAuth();

  const { data: wishlistItems = [], isLoading } = useQuery({
    queryKey: ['wishlist', user?.id],
    queryFn: async () => {
      if (!user) return [];
      try {
        const { data, error } = await supabase
          .from('wishlists')
        .select(`
          id,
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

        console.log('Raw Wishlist Data:', data);

        // Map the relational Supabase data into the Product interface shape
        return (data || [])
          .filter((item: any) => {
            const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
            const products = variant?.products;
            const productData = Array.isArray(products) ? products[0] : products;
            return variant && productData;
          })
          .map((item: any) => {
            const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
            const products = variant?.products;
            const productData = Array.isArray(products) ? products[0] : products;
            
            const mappedProduct: Product = {
              id: productData.id,
              productName: productData.product_name,
              modelNumber: productData.model_number,
              description: productData.description,
              frameShape: productData.frame_shape,
              gender: productData.gender,
              brandId: productData.brand_id,
              categoryId: productData.category_id,
              isFeatured: productData.is_featured,
              averageRating: productData.average_rating,
              reviewCount: productData.review_count,
              isActive: productData.is_active,
              variants: [{
                id: variant.id,
                productId: variant.product_id,
                color: variant.color,
                frameSize: variant.frame_size,
                sku: variant.sku,
                sellingPrice: variant.selling_price,
                mrp: variant.mrp,
                isActive: variant.is_active,
                averageRating: productData.average_rating,
                reviewCount: productData.review_count,
                images: variant.product_images?.map((img: any) => ({
                  id: img.id,
                  variantId: variant.id,
                  imageUrl: img.image_url,
                  isPrimary: img.is_primary,
                  displayOrder: img.display_order,
                  altText: img.alt_text
                })) || []
              }]
            };
            
            return mappedProduct;
          });
      } catch (error) {
        console.error('Failed to fetch wishlist:', error);
        throw error;
      }
    },
    enabled: !!user,
  });

  const [hiddenItems, setHiddenItems] = useState<string[]>([]);

  const handleRemoveFromWishlist = (productId: string) => {
    setHiddenItems(prev => [...prev, productId]);
  };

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

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-white min-h-[70vh]">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Wishlist</h1>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-[3/4] w-full animate-pulse rounded-2xl bg-neutral-300/30" />
          ))}
        </div>
      ) : wishlistItems.length === 0 ? (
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
          {wishlistItems.filter(p => !hiddenItems.includes(p.id)).map((product) => (
            <ProductCard 
              key={product.id} 
              product={mapToUIProduct(product)} 
              isWishlistedProp={true}
              onRemoveFromWishlist={handleRemoveFromWishlist}
            />
          ))}
        </div>
      )}
    </div>
  );
}