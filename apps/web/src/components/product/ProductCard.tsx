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

export default function ProductCard({ product }: ProductCardProps) {
  const { items, addItem } = useCart();
  const { selectedProducts, toggleProduct } = useCompare();
  const [isAdding, setIsAdding] = useState(false);

  // --- BRUTE FORCE DATA EXTRACTION ---
  const p = product as any;
  const productName = p.productName || p.product_name || 'Unknown Product';
  const frameShape = p.frameShape || p.frame_shape || '';
  const reviewCount = p.reviewCount || p.review_count || 0;
  const averageRating = p.averageRating || p.average_rating || 0;

  // Dig safely into the nested arrays
  const variants = p.variants || p.product_variants || [];
  const activeVariants = variants.filter((v: any) => v.isActive === true || v.is_active === true);

  // Grab the first valid variant, fallback to any variant if none are active
  const targetVariant = activeVariants[0] || variants[0] || {};

  const sellingPrice = targetVariant.sellingPrice || targetVariant.selling_price || 0;
  const mrp = targetVariant.mrp || 0;
  const hasDiscount = mrp > sellingPrice;

  // Dig safely into the nested images
  const images = targetVariant.images || targetVariant.product_images || [];
  const primaryImgObj = images.find((img: any) => img.isPrimary === true || img.is_primary === true) || images[0] || {};

  // Get the raw URL
  let finalImageUrl = primaryImgObj.imageUrl || primaryImgObj.image_url || "";

  // INTERCEPT PICSUM
  if (finalImageUrl.includes('picsum')) {
    finalImageUrl = "https://images.unsplash.com/photo-1591076482161-42ce6da69f67?auto=format&fit=crop&q=80&w=400&h=500";
  }

  // --- ACTIONS ---
  const isInCart = items.some((item) => item.variantId === targetVariant.id);
  const isCompared = selectedProducts.some((prod) => prod.id === product.id);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (targetVariant.id) {
      addItem({
        variantId: targetVariant.id,
        quantity: 1,
        variant: {
          id: targetVariant.id,
          productId: product.id,
          color: targetVariant.color,
          frameSize: targetVariant.frameSize || targetVariant.frame_size,
          sku: targetVariant.sku,
          sellingPrice: sellingPrice,
          mrp: mrp,
          productName: productName,
          imageUrl: finalImageUrl,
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
      <div className="aspect-square w-full overflow-hidden bg-[#F5F2E8] relative">

        <button
          onClick={handleCompare}
          className={`absolute top-3 left-3 z-10 rounded-full p-2 transition-colors shadow-sm ${isCompared
              ? 'bg-[#3B062C] text-white hover:bg-[#5B3A48]'
              : 'bg-white/80 text-[#3B062C] hover:bg-[#3B062C] hover:text-white'
            }`}
          title={isCompared ? 'Remove from Compare' : 'Add to Compare'}
        >
          <Scale className="h-4 w-4" />
        </button>

        {finalImageUrl ? (
          <img
            src={finalImageUrl}
            alt={productName}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-[#3A4A52]/60">
            No image available
          </div>
        )}

        {targetVariant.id && (
          <button
            onClick={handleAddToCart}
            className={`absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full shadow-md transition-colors duration-200 ${isInCart
                ? 'bg-[#5B3A48] text-white hover:bg-[#3B062C]'
                : 'bg-white text-[#3B062C] hover:bg-neutral-100'
              }`}
            title={isInCart ? 'In cart' : 'Add to cart'}
          >
            {isAdding ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
          </button>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1 bg-[#F5F2E8]">
        <p className="text-xs font-bold text-yellow-600 uppercase tracking-wider mb-1">
          {frameShape}
        </p>
        <h3 className="font-display text-base text-neutral-800 truncate">
          {productName}
        </h3>

        {reviewCount > 0 && (
          <div className="flex items-center gap-1 text-xs text-neutral-600 mb-2 mt-1">
            <span className="text-yellow-600">★</span>
            <span>{Number(averageRating).toFixed(1)}</span>
            <span>({reviewCount})</span>
          </div>
        )}

        {targetVariant.id ? (
          <div className="mt-auto flex items-baseline gap-2 pt-2">
            <span className="text-base font-bold text-neutral-900">
              {formatCurrencyINR(sellingPrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs font-medium text-neutral-400 line-through">
                {formatCurrencyINR(mrp)}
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