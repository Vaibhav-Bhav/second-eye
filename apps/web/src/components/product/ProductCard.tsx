import { useState } from 'react';
import { Link } from 'react-router';
import { Scale, ShoppingBag, Check } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { useCompare } from '../../contexts/CompareContext';
import { toast } from 'sonner';
import type { UIProduct } from '../../types/ui-product';

interface ProductCardProps {
  product: UIProduct;
  view?: 'grid' | 'list';
}

const BASE_COLORS: Record<string, string> = {
  'black': '#2A2A2A',
  'blue': '#1C3144',
  'brown': '#4A3728',
  'green': '#4A5D23',
  'grey': '#696969',
  'purple': '#5A4B81',
  'red': '#8B0000',
  'pink': '#FFC0CB',
  'gold': '#FFD700',
  'transparent': 'transparent',
  'peach': '#FFCBA4',
  'white': '#FFFFFF',
};

const getSwatchStyle = (colorString: string) => {
  const parts = colorString.toLowerCase().split('+').map(p => p.trim());
  const hexes = parts.map(p => BASE_COLORS[p] || '#E5E7EB'); // Fallback to light grey if unknown

  if (hexes.length === 1) {
    return { background: hexes[0] };
  }
  if (hexes.length === 2) {
    return { background: `linear-gradient(to bottom, ${hexes[0]} 50%, ${hexes[1]} 50%)` };
  }
  // 3 or more colors
  return { background: `linear-gradient(to bottom, ${hexes[0]} 33.33%, ${hexes[1]} 33.33% 66.66%, ${hexes[2]} 66.66%)` };
};

export default function ProductCard({ product, view = 'grid' }: ProductCardProps) {
  const { items, addItem, removeItem } = useCart();
  const { selectedProducts, toggleProduct } = useCompare();
  const [isAdding, setIsAdding] = useState(false);

  const currentVariantId = product.defaultVariantId;
  const cartItem = items.find((item) => item.variantId === currentVariantId);
  const isInCart = !!cartItem;
  const isCompared = selectedProducts.some(p => p.id === product.id);

  const handleCartToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!currentVariantId) {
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
          className={`absolute top-3 left-3 z-10 rounded-full p-2 transition-colors shadow-sm ${isCompared
              ? 'bg-[#3D0324] text-white hover:bg-[#2A0219]'
              : 'bg-white/80 text-[#3D0324] hover:bg-[#3D0324] hover:text-white'
            }`}
          title="Compare"
        >
          <Scale className="w-4 h-4" />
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
        <p className="text-xs font-bold text-yellow-600 uppercase tracking-wider mb-1">{product.shape}</p>
        <h3 className="font-display text-base text-neutral-800 truncate">{product.name}</h3>

        <div className="flex items-center gap-1 text-xs text-neutral-600 mb-2 mt-1">
          <span className="text-yellow-600">★</span>
          <span>{Number(product.rating || 4.5).toFixed(1)}</span>
          <span>({product.reviewCount})</span>
        </div>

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