import { useState } from 'react';
import { Link } from 'react-router';
import type { Product } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';
import { useCart } from '../../contexts/CartContext';
import { useCompare } from '../../contexts/CompareContext';
import { ShoppingBag, Check, Scale } from 'lucide-react';

interface ProductCardProps {
  product: Product;
}

// Card price shows the cheapest active variant's pre-tax price, with a
// "+ GST at checkout" note — do NOT present this as the final price
// (owner-confirmed, see docs/schema-decisions.md #7).
export default function ProductCard({ product }: ProductCardProps) {
  const { items, addItem } = useCart();
  const { selectedProducts, toggleProduct } = useCompare();
  
  const [isAdding, setIsAdding] = useState(false);
  const activeVariants = product.variants?.filter((v) => v.isActive) ?? [];
  const cheapest = activeVariants.reduce<typeof activeVariants[number] | undefined>((min, v) => {
    if (!min || v.sellingPrice < min.sellingPrice) return v;
    return min;
  }, undefined);

  const isInCart = items.some(item => item.variantId === cheapest?.id);

  const primaryImage =
    cheapest?.images?.find((img) => img.isPrimary)?.imageUrl ?? cheapest?.images?.[0]?.imageUrl;

  const hasDiscount = cheapest && cheapest.mrp > cheapest.sellingPrice;
  const isCompared = selectedProducts.some(p => p.id === product.id);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (cheapest) {
      addItem({
        variantId: cheapest.id,
        quantity: 1,
        variant: {
          id: cheapest.id,
          productId: product.id,
          color: cheapest.color,
          frameSize: cheapest.frameSize,
          sku: cheapest.sku,
          sellingPrice: cheapest.sellingPrice,
          mrp: cheapest.mrp,
          productName: product.productName,
          imageUrl: primaryImage,
        },
      });
      setIsAdding(true);
      setTimeout(() => setIsAdding(false), 1500);
    }
  };

  const handleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleProduct(product);
  };

  return (
    <Link
      to={`/products/${product.id}`}
      className="group flex flex-col bg-white rounded-2xl overflow-hidden border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300 relative"
    >
      {/* Image area — Off-White surface */}
      <div className="aspect-square w-full overflow-hidden bg-[#F5F2E8] relative">

        {/* ── Compare toggle — STRICT: Burgundy bg, Off-White icon ── */}
        <button
          onClick={handleCompare}
          className={`absolute top-3 left-3 z-10 rounded-full p-2 transition-colors shadow-sm ${
            isCompared
              ? 'bg-[#3B062C] text-white hover:bg-[#5B3A48]'
              : 'bg-white/80 text-[#3B062C] hover:bg-[#3B062C] hover:text-white'
          }`}
          title={isCompared ? 'Remove from Compare' : 'Add to Compare'}
        >
          <Scale className="h-4 w-4" />
        </button>

        {primaryImage ? (
          <img
            src={primaryImage}
            alt={cheapest?.images?.find((img) => img.isPrimary)?.altText ?? product.productName}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-[#3A4A52]/60">
            No image
          </div>
        )}

        {/* ── Cart toggle ── */}
        {cheapest && (
          <button
            onClick={handleAddToCart}
            className={`absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-colors duration-200 ${
              isInCart
                ? 'bg-[#5B3A48] text-white hover:bg-[#3B062C]'
                : 'bg-white text-[#3B062C] hover:bg-neutral-100'
            }`}
            title={isInCart ? 'In cart' : 'Add to cart'}
          >
            {isAdding ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
          </button>
        )}
      </div>

      {/* Card info */}
      <div className="p-4 flex flex-col flex-1 bg-[#F5F2E8]">
        <p className="text-xs font-bold text-yellow-600 uppercase tracking-wider mb-1">
          {product.frameShape}
        </p>
        <h3 className="font-display text-base text-neutral-800 truncate">
          {product.productName}
        </h3>

        {product.reviewCount > 0 && (
          <div className="flex items-center gap-1 text-xs text-neutral-600 mb-2 mt-1">
            <span className="text-yellow-600">★</span>
            <span>{product.averageRating.toFixed(1)}</span>
            <span>({product.reviewCount})</span>
          </div>
        )}

        {cheapest ? (
          <div className="mt-auto flex items-baseline gap-2 pt-2">
            <span className="text-base font-bold text-neutral-900">
              {formatCurrencyINR(cheapest.sellingPrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs font-medium text-neutral-400 line-through">
                {formatCurrencyINR(cheapest.mrp)}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-auto pt-2 text-sm text-neutral-400">Out of stock</p>
        )}
      </div>
    </Link>
  );
}
