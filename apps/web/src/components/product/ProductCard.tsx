import { useState } from 'react';
import { Link } from 'react-router';
import { Scale, Heart, Glasses } from 'lucide-react';
import { useCompare } from '../../contexts/CompareContext';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { useWishlistIds } from '../../hooks/useWishlistIds';
import { apiClient } from '../../lib/api-client';
import type { UIProduct } from '../../types/ui-product';
import { BASE_COLORS, getSwatchStyle } from '../../utils/colorSwatches';

export { BASE_COLORS, getSwatchStyle };

interface ProductCardProps {
  product: UIProduct;
  view?: 'grid' | 'list';
  isWishlistedProp?: boolean;
  onRemoveFromWishlist?: (productId: string) => void;
  onWishlistToggle?: () => void;
}

export default function ProductCard({
  product,
  view = 'grid',
  isWishlistedProp = false,
  onRemoveFromWishlist,
  onWishlistToggle,
}: ProductCardProps) {
  const { selectedProducts, toggleProduct } = useCompare();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { wishlistIds } = useWishlistIds();
  const [imageError, setImageError] = useState(false);

  const currentVariantId = product.defaultVariantId;
  const isCompared = selectedProducts.some(p => p.id === product.id);

  // Use global state
  const isWishlisted = wishlistIds.some((item: any) => item.variant_id === currentVariantId) || isWishlistedProp;

  const handleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleProduct(product._raw);
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      toast.error('Please sign in to modify wishlist.');
      return;
    }

    const targetId = currentVariantId || product.id;

    if (onRemoveFromWishlist && isWishlisted) {
      onRemoveFromWishlist(product.id);
    }

    try {
      if (isWishlisted) {
        try {
          await apiClient.delete(`/wishlist/${targetId}`);
        } catch {
          const existing = wishlistIds.find((item: any) => item.variant_id === currentVariantId);
          if (existing) {
            await supabase.from('wishlists').delete().eq('id', existing.id);
          }
        }

        queryClient.setQueryData(['wishlistIds', user.id], (old: any) =>
          old ? old.filter((item: any) => item.variant_id !== currentVariantId) : []
        );

        toast.success('Removed from wishlist', {
          style: { background: '#FFFFFF', color: '#171717', border: '1px solid #D4AF37', fontWeight: '600' },
          icon: <Heart className="w-4 h-4 text-[#D4AF37] fill-[#D4AF37]" />
        });
      } else {
        try {
          await apiClient.post('/wishlist', { variantId: currentVariantId });
        } catch {
          const { error } = await supabase.from('wishlists').insert({
            user_id: user.id,
            variant_id: currentVariantId,
          });
          if (error && error.code !== '23505') throw error;
        }

        queryClient.setQueryData(['wishlistIds', user.id], (old: any) => {
          if (!old) return [{ id: 'temp', variant_id: currentVariantId }];
          if (!old.some((item: any) => item.variant_id === currentVariantId)) {
            return [...old, { id: 'temp', variant_id: currentVariantId }];
          }
          return old;
        });

        toast.success('Added to wishlist', {
          style: { background: '#F0FDF4', color: '#166534', border: '1px solid #BBF7D0', fontWeight: '600' },
          icon: <Heart className="w-4 h-4 text-[#166534] fill-[#166534]" />
        });
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
        queryClient.invalidateQueries({ queryKey: ['wishlistIds'] }),
        queryClient.invalidateQueries({ queryKey: ['wishlist-ids'] }),
      ]);
      onWishlistToggle?.();
    } catch (err) {
      toast.error('Failed to update wishlist');
    }
  };

  return (
    <Link
      to={`/products/${product.id}`}
      className={`group flex bg-white rounded-2xl overflow-hidden border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300 relative ${view === 'grid' ? 'flex-col' : 'flex-row h-56'}`}
    >
      {/* Image Area - Edge-to-Edge */}
      <div className={`relative bg-transparent p-6 flex items-center justify-center overflow-hidden ${view === 'grid' ? 'aspect-[4/3]' : 'w-1/3 min-w-[200px]'}`}>

        {/* Compare Overlay (Top Left) */}
        <button
          onClick={handleCompare}
          className={`absolute top-3 left-3 z-10 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-all duration-300 ${isCompared
            ? 'bg-[#3D0324] text-white hover:bg-white hover:text-[#3D0324] hover:ring-2 hover:ring-[#3D0324]'
            : 'bg-white text-[#3D0324] hover:bg-[#3D0324] hover:text-white'
            }`}
          title="Compare"
        >
          <Scale className="w-5 h-5" />
        </button>

        {/* Wishlist Overlay (Top Right) */}
        <button
          onClick={handleWishlist}
          className={`absolute top-3 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-all duration-300 ${isWishlisted
            ? 'bg-[#3D0324] text-white hover:bg-white hover:text-[#3D0324] hover:ring-2 hover:ring-[#3D0324]'
            : 'bg-white text-[#3D0324] hover:bg-[#3D0324] hover:text-white'
            }`}
          title={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {product.imageUrl && !imageError ? (
          <img
            src={product.imageUrl}
            alt={product.name || 'Spectacle Frame'}
            onError={() => setImageError(true)}
            className="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105 group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-50 text-neutral-400 p-4 border border-dashed border-neutral-200 rounded-xl">
            <Glasses className="w-10 h-10 stroke-1 mb-1 text-neutral-300" />
            <span className="text-xs font-medium text-neutral-500 text-center">{product.name || 'Spectacle Frame'}</span>
          </div>
        )}
      </div>

      {/* Details Area - Soft Beige */}
      <div className="p-4 flex flex-col flex-1 bg-transparent">
        <div className="flex items-center justify-between mb-1">
          <p className="text-xs font-bold text-yellow-600 uppercase tracking-wider">{product.shape}</p>
        </div>
        <h3 className="font-display text-base text-neutral-800 truncate">{product.name}</h3>

        {/* Render ONLY if the product has at least 1 real approved review */}
        {((product as any).reviewCount ?? (product as any).review_count ?? 0) > 0 &&
         ((product as any).rating ?? (product as any).average_rating ?? 0) > 0 ? (
          <div className="flex items-center gap-1 text-xs text-neutral-600 mb-2 mt-1">
            <span className="text-amber-500">★</span>
            <span className="font-semibold text-neutral-800">
              {Number((product as any).rating ?? (product as any).average_rating).toFixed(1)}
            </span>
            <span className="text-neutral-400">({(product as any).reviewCount ?? (product as any).review_count})</span>
          </div>
        ) : null}

        <div className="mt-auto flex items-end justify-between">
          <div>
            {(() => {
              const sellingPrice = Number(product.price ?? (product as any).sellingPrice ?? 0);
              const mrp = Number(product.mrp ?? product.originalPrice ?? 0);
              const hasDiscount = mrp > sellingPrice && sellingPrice > 0;
              const discountPct = hasDiscount ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0;
              return (
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-base font-bold text-[#3B0B24]">
                    ₹{sellingPrice.toLocaleString('en-IN')}
                  </span>
                  {hasDiscount && (
                    <>
                      <span className="text-xs text-neutral-400 line-through">
                        ₹{mrp.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                        {discountPct}% OFF
                      </span>
                    </>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="flex -space-x-1.5">
            {(product.colors || []).slice(0, 3).map((color: string, i: number) => (
              <div key={i} className="w-4 h-4 rounded-full border border-slate-300 shadow-sm" style={getSwatchStyle(color)} title={color} />
            ))}
            {(product.colors?.length || 0) > 3 && (
              <div className="w-4 h-4 rounded-full border-2 border-white bg-gray-200 flex items-center justify-center text-[7px] font-bold text-gray-600 shadow-sm">
                +{(product.colors?.length || 0) - 3}
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}