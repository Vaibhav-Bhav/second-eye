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
      className="card group overflow-hidden transition-shadow duration-150 hover:shadow-md relative"
    >
      <div className="aspect-[3/2] w-full overflow-hidden bg-cream-surface relative">
        <button
          onClick={handleCompare}
          className={`absolute top-2 left-2 z-10 p-2 rounded-full backdrop-blur-md shadow-sm transition-colors ${
            isCompared 
              ? 'bg-primary text-white' 
              : 'bg-cream-hover/90 text-primary hover:bg-cream-hover hover:text-primary'
          }`}
          title={isCompared ? "Remove from Compare" : "Add to Compare"}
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
          <div className="flex h-full items-center justify-center text-sm text-neutral-600">
            No image
          </div>
        )}

        {cheapest && (
          <button
            onClick={handleAddToCart}
            className={`absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-all ${
              isInCart
                ? 'bg-primary text-white'
                : 'bg-cream-hover text-primary hover:bg-primary hover:text-white'
            }`}
            title={isInCart ? 'In cart' : 'Add to cart'}
          >
            {isAdding ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
          </button>
        )}
      </div>

      <div className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-secondary-dark">
          {product.frameShape}
        </p>
        <h3 className="mt-1 truncate font-display text-base text-neutral-900">
          {product.productName}
        </h3>

        {product.reviewCount > 0 && (
          <div className="mt-1 flex items-center gap-1 text-xs text-neutral-600">
            <span className="text-secondary-dark">★</span>
            <span>{product.averageRating.toFixed(1)}</span>
            <span>({product.reviewCount})</span>
          </div>
        )}

        {cheapest ? (
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-base font-semibold text-neutral-900">
              {formatCurrencyINR(cheapest.sellingPrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-secondary line-through">
                {formatCurrencyINR(cheapest.mrp)}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">Out of stock</p>
        )}
      </div>
    </Link>
  );
}
