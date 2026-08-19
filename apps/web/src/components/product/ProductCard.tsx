import { Link } from 'react-router';
import type { Product } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';

interface ProductCardProps {
  product: Product;
}

// Card price shows the cheapest active variant's pre-tax price, with a
// "+ GST at checkout" note — do NOT present this as the final price
// (owner-confirmed, see docs/schema-decisions.md #7).
export default function ProductCard({ product }: ProductCardProps) {
  const activeVariants = product.variants?.filter((v) => v.isActive) ?? [];
  const cheapest = activeVariants.reduce<typeof activeVariants[number] | undefined>((min, v) => {
    if (!min || v.sellingPrice < min.sellingPrice) return v;
    return min;
  }, undefined);

  const primaryImage =
    cheapest?.images?.find((img) => img.isPrimary)?.imageUrl ?? cheapest?.images?.[0]?.imageUrl;

  const hasDiscount = cheapest && cheapest.mrp > cheapest.sellingPrice;

  return (
    <Link
      to={`/products/${product.id}`}
      className="card group overflow-hidden transition-shadow duration-150 hover:shadow-md"
    >
      <div className="aspect-[3/2] w-full overflow-hidden bg-neutral-50">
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
              <span className="text-xs text-neutral-600 line-through">
                {formatCurrencyINR(cheapest.mrp)}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">Out of stock</p>
        )}
        <p className="text-[11px] text-neutral-600">+ GST at checkout</p>
      </div>
    </Link>
  );
}
