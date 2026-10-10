import { useState } from 'react';
import { Link } from 'react-router';
import { Scale, ShoppingBag, Check, Heart } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { useCompare } from '../../contexts/CompareContext';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { useWishlistIds } from '../../hooks/useWishlistIds';
import { apiClient } from '../../lib/api-client';
import type { UIProduct } from '../../types/ui-product';

interface ProductCardProps {
  product: UIProduct;
  view?: 'grid' | 'list';
  isWishlistedProp?: boolean;
  onRemoveFromWishlist?: (productId: string) => void;
  onWishlistToggle?: () => void;
}

export const BASE_COLORS: Record<string, string> = {
  'black': '#252424ff',
  'blue': '#395571ff',
  'brown': '#6d4f3bd8',
  'green': '#3e8363ff',
  'grey': '#8A8D91',
  'purple': '#8855a3ff',
  'red': '#b82e3eff',
  'pink': '#e1afb0ff',
  'gold': '#e9e139ff',
  'transparent': 'transparent',
  'peach': '#E6CDBA',
  'white': '#F3F4F6',
};

export const getSwatchStyle = (colorString?: string | null) => {
  const parts = (colorString || '').toLowerCase().split('+').map(p => p.trim());

  if (parts.length === 1 && parts[0] === 'transparent') {
    return {
      background: 'linear-gradient(135deg, #f8f9fa 0%, #e2e8f0 100%)',
      border: '1px solid #cbd5e1'
    };
  }

  const hexes = parts.map(p => {
    if (p === 'transparent') return '#E2E8F0';
    return BASE_COLORS[p] || '#E5E7EB';
  });

  if (hexes.length === 1) {
    return { background: hexes[0] };
  }
  if (hexes.length === 2) {
    return { background: `linear-gradient(to bottom, ${hexes[0]} 50%, ${hexes[1]} 50%)` };
  }
  // 3 or more colors
  return { background: `linear-gradient(to bottom, ${hexes[0]} 33.33%, ${hexes[1]} 33.33% 66.66%, ${hexes[2]} 66.66%)` };
};

export default function ProductCard({
  product,
  view = 'grid',
  isWishlistedProp = false,
  onRemoveFromWishlist,
  onWishlistToggle,
}: ProductCardProps) {
  const { items, addItem, removeItem } = useCart();
  const { selectedProducts, toggleProduct } = useCompare();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { wishlistIds } = useWishlistIds();
  const [isAdding, setIsAdding] = useState(false);

  const currentVariantId = product.defaultVariantId;
  const currentVariant = product._raw?.variants?.find((v: any) => v.id === currentVariantId)
    || product._raw?.product_variants?.find((v: any) => v.id === currentVariantId)
    || product._raw?.variants?.[0]
    || product._raw?.product_variants?.[0];

  const stock = (currentVariant as any)?.stock_quantity ?? (currentVariant as any)?.stockQuantity ?? (currentVariant as any)?.total_inventory;
  const isOutOfStock = stock !== undefined ? stock <= 0 : false;

  const cartItem = items.find((item) => item.variantId === currentVariantId);
  const isInCart = !isInCartHelper(isOutOfStock) && !!cartItem;
  const isCompared = selectedProducts.some(p => p.id === product.id);

  function isInCartHelper(outOfStock: boolean) {
    return outOfStock;
  }

  // Use global state
  const isWishlisted = wishlistIds.some((item: any) => item.variant_id === currentVariantId) || isWishlistedProp;

  const handleCartToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!currentVariantId || isOutOfStock) {
      toast.error('Product is out of stock.');
      return;
    }

    if (isInCart) {
      removeItem(cartItem!.id);
    } else {
      addItem({
        variantId: currentVariantId,
        quantity: 1,
        variant: {
          id: currentVariantId,
          productId: product.id,
          color: product.colors?.[0] || '',
          frameSize: product.frameWidth || '',
          sku: '',
          sellingPrice: product.price,
          mrp: product.originalPrice,
          productName: product.name,
          imageUrl: product.imageUrl,
        }
      });
      setIsAdding(true);
      setTimeout(() => {
        setIsAdding(false);
      }, 1000);
    }
  };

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
          icon: <Check className="w-4 h-4 text-[#166534]" />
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

        {/* Add to Cart Overlay (Bottom Right on Image) */}
        <button
          onClick={handleCartToggle}
          className={`absolute bottom-3 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-all duration-300 ${
            isAdding
              ? 'bg-white text-[#3D0324] ring-2 ring-[#3D0324] scale-110' // STATE 2: Animating Pop
              : isInCart
                ? 'bg-[#3D0324] text-white hover:bg-white hover:text-[#3D0324] hover:ring-2 hover:ring-[#3D0324]' // STATE 3: In Cart
                : 'bg-white text-[#3D0324] hover:bg-[#3D0324] hover:text-white' // STATE 1: Default
            }`}
          title={isInCart ? 'Remove from cart' : 'Add to Cart'}
        >
          {isAdding ? (
            <Check strokeWidth={3} className="w-5 h-5 transition-transform duration-300 scale-100" />
          ) : (
            <ShoppingBag className={`w-5 h-5 transition-transform duration-300 ${isInCart ? 'scale-100' : 'hover:scale-110'}`} />
          )}
        </button>

        <img
          src={product.imageUrl}
          alt={product.name}
          className="w-full h-full object-contain mix-blend-multiply brightness-105 contrast-105 group-hover:scale-105 transition-transform duration-500"
        />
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
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-base font-bold text-neutral-900">₹{product.price}</span>
              {product.originalPrice > product.price && (
                <span className="text-xs font-medium text-neutral-400 line-through">₹{product.originalPrice}</span>
              )}
            </div>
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