import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Heart, SlidersHorizontal, ArrowUpDown, LayoutGrid, Scale, ShoppingBag, Check } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import type { UIProduct } from '../types/ui-product';
import { Drawer } from '../components/ui/Drawer';
import FilterPanel from '../components/product/FilterPanel';
import { useCart } from '../contexts/CartContext';
import { useCompare } from '../contexts/CompareContext';
import { toast } from 'sonner';
import { CompareActionBar } from '../components/compare/CompareActionBar';

export default function ProductListing() {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryId = searchParams.get('category');
  const gender = searchParams.get('gender');
  const frameShape = searchParams.get('frameShape');

  const [isSortOpen, setIsSortOpen] = useState(false);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [view, setView] = useState<'grid' | 'list'>('grid');

  const frameSize = searchParams.get('frameSize');
  const brand = searchParams.get('brand');
  const frameColor = searchParams.get('frameColor');
  const frameType = searchParams.get('frameType');
  const material = searchParams.get('material');
  const priceRange = searchParams.get('priceRange');
  const sort = searchParams.get('sort');

  const handleClearFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const { items, addItem, removeItem } = useCart();
  const [addingItems, setAddingItems] = useState<Record<string, boolean>>({});
  const { toggleProduct, selectedProducts } = useCompare();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['ui-products', searchParams.toString()],
    queryFn: async () => {
      console.log('--- FETCHING PRODUCTS FROM API ---');
      const response = await apiClient.get<{ products: any[], facets: any }>(`/products?${searchParams.toString()}`);

      const mapped = response.products.map((p: any) => {
        const variants = p.variants || [];
        const firstVariant = variants.find((v: any) => v.isActive) || variants[0] || {};
        const images = firstVariant.images || [];
        const primaryImg = images.find((i: any) => i.isPrimary)?.imageUrl || images[0]?.imageUrl || 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';

        const price = firstVariant.sellingPrice || 0;
        const originalPrice = firstVariant.mrp || 0;
        const discount = originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

        const colors = [...new Set(variants.map((v: any) => v.color).filter(Boolean))] as string[];

        return {
          id: p.id,
          name: p.productName,
          brand: 'SecondEye', // generic fallback
          price,
          originalPrice,
          discount,
          rating: p.averageRating || 4.5,
          reviewCount: p.reviewCount || 12,
          frameWidth: firstVariant.frameSize || '135mm',
          faceWidth: 'Medium',
          colors,
          category: 'Category',
          gender: p.gender || 'Unisex',
          shape: p.frameShape || 'SQUARE',
          tags: p.isFeatured ? ['Bestseller'] : [],
          imageUrl: primaryImg,
          _raw: p,
          defaultVariantId: firstVariant.id
        } as UIProduct;
      });

      return { products: mapped, facets: response.facets };
    }
  });

  const products = data?.products;

  const filterCount = [categoryId, gender, frameShape, frameSize, brand, frameColor, frameType, material, priceRange]
    .filter(Boolean)
    .reduce((acc, curr) => acc + (curr ? curr.split(',').length : 0), 0);

  return (
    <div className="bg-gray-50 min-h-screen pb-40">
      {/* Elegant Header */}
      <div className="max-w-[1440px] mx-auto px-4 pt-12 pb-4">
        <h1 className="font-display text-4xl lg:text-5xl font-bold text-neutral-900 mb-2 capitalize tracking-tight">
          {categoryId || gender || frameShape || 'All Eyewear'}
        </h1>
        <p className="text-neutral-500 tracking-wide font-medium">
          {isLoading ? 'Curating styles...' : `Showing ${products?.length || 0} curated styles`}
        </p>
      </div>

      {/* Main Layout Area */}
      <div className="max-w-[1440px] mx-auto p-4 flex flex-col gap-8 items-start">
        {/* Product Grid Area */}
        <div className="w-full">
          {isError ? (
            <div className="bg-red-50 border-l-4 border-red-500 p-6 rounded-r-lg max-w-3xl mx-auto my-12">
              <h3 className="text-red-800 font-bold text-lg mb-2">Error Loading Products</h3>
              <p className="text-red-700 font-mono text-sm break-words whitespace-pre-wrap">
                {error instanceof Error ? error.message : JSON.stringify(error)}
              </p>
              <p className="text-red-600 text-sm mt-4">
                Check the browser console for more details.
              </p>
            </div>
          ) : isLoading ? (
            <div className={`grid gap-6 ${view === 'grid' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'grid-cols-1'}`}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="animate-pulse flex flex-col bg-white rounded-3xl p-4 h-96 border border-gray-100" />
              ))}
            </div>
          ) : products && products.length > 0 ? (
            <div className={`grid gap-8 ${view === 'grid' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'grid-cols-1'}`}>
              {products.map((product: UIProduct) => (
                <Link to={`/products/${product.id}`} key={product.id} className={`group flex bg-white rounded-2xl overflow-hidden border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300 relative ${view === 'grid' ? 'flex-col' : 'flex-row h-56'}`}>

                  {/* Image Area - Edge-to-Edge */}
                  <div className={`relative bg-gray-50 flex items-center justify-center overflow-hidden ${view === 'grid' ? 'aspect-square' : 'w-1/3 min-w-[200px]'}`}>
                    {/* Compare Overlay (Top Left) */}
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleProduct(product._raw);
                      }}
                      className={`absolute top-3 left-3 z-10 rounded-full p-2 transition-colors shadow-sm ${selectedProducts.some(p => p.id === product.id)
                          ? 'bg-[#3D0324] text-white hover:bg-[#2A0219]'
                          : 'bg-white/80 text-[#3D0324] hover:bg-[#3D0324] hover:text-white'
                        }`}
                      title="Compare"
                    >
                      <Scale className="w-4 h-4" />
                    </button>

                    {/* Add to Cart Overlay (Bottom Right on Image) */}
                    {(() => {
                      const currentVariantId = product.defaultVariantId;
                      // Match the specific cartItem UUID to enable successful removal
                      const cartItem = items.find((item) => item.variantId === currentVariantId);
                      const isInCart = !!cartItem;
                      const isAdding = !!addingItems[product.id];

                      const handleCartToggle = (e: React.MouseEvent) => {
                        e.preventDefault();
                        e.stopPropagation();

                        if (!currentVariantId) {
                          toast.error('Product is out of stock.');
                          return;
                        }

                        if (isInCart) {
                          // Remove using the Cart Context's required UUID
                          removeItem(cartItem.id);
                        } else {
                          addItem({
                            variantId: currentVariantId,
                            quantity: 1,
                            variant: {
                              id: currentVariantId,
                              productId: product.id,
                              color: product.colors[0],
                              frameSize: product.frameWidth,
                              sku: '',
                              sellingPrice: product.price,
                              mrp: product.originalPrice,
                              productName: product.name,
                              imageUrl: product.imageUrl,
                            }
                          });
                          
                          // Trigger the 1-second Tick animation for THIS specific product
                          setAddingItems(prev => ({ ...prev, [product.id]: true }));
                          setTimeout(() => {
                            setAddingItems(prev => ({ ...prev, [product.id]: false }));
                          }, 1000);
                        }
                      };

                      return (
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
                      );
                    })()}

                    <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover mix-blend-multiply group-hover:scale-105 transition-transform duration-500" />
                  </div>

                  {/* Details Area - Soft Beige */}
                  <div className="p-4 flex flex-col flex-1 bg-white border-t border-gray-100">
                    <p className="text-xs font-bold text-yellow-600 uppercase tracking-wider mb-1">{product.shape}</p>
                    <h3 className="font-display text-base text-neutral-800 truncate">{product.name}</h3>

                    <div className="flex items-center gap-1 text-xs text-neutral-600 mb-2 mt-1">
                      <span className="text-yellow-600">★</span>
                      <span>{product.rating.toFixed(1)}</span>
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
                        {product.colors.slice(0, 3).map((color: string, i: number) => (
                          <div key={i} className="w-4 h-4 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: color.toLowerCase() }} title={color} />
                        ))}
                        {product.colors.length > 3 && (
                          <div className="w-4 h-4 rounded-full border-2 border-white bg-gray-200 flex items-center justify-center text-[7px] font-bold text-gray-600 shadow-sm">
                            +{product.colors.length - 3}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                </Link>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <span className="text-2xl">👓</span>
              </div>
              <h3 className="font-display font-bold text-xl text-gray-900 mb-2">No frames found</h3>
              <p className="text-gray-500 text-sm max-w-xs mb-6">We couldn't find any products matching your current filters. Try removing some filters to see more results.</p>
              <button
                onClick={handleClearFilters}
                className="rounded-full bg-[#3D0324] px-8 py-3 text-sm font-bold tracking-wide text-white shadow-sm hover:bg-[#2A0219] transition-colors"
              >
                CLEAR ALL FILTERS
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Unified Sticky Bottom Container */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex flex-col">
        <CompareActionBar />

        {/* Sort/Filter/View Action Bar */}
        <div className="w-full bg-white/90 backdrop-blur-md border-t border-neutral-200/60 shadow-[0_-8px_30px_rgba(0,0,0,0.08)]">
          <div className="max-w-[1440px] mx-auto grid grid-cols-3 divide-x divide-neutral-200/60">
            <button
              onClick={() => setIsSortOpen(true)}
              className="flex items-center justify-center gap-2 py-4 text-xs font-bold tracking-widest text-neutral-800 hover:bg-neutral-50 transition-colors"
            >
              <ArrowUpDown className="w-4 h-4" />
              SORT BY
            </button>

            <button
              onClick={() => setIsFiltersOpen(true)}
              className="flex items-center justify-center gap-2 py-4 text-xs font-bold tracking-widest text-neutral-800 hover:bg-neutral-50 transition-colors relative"
            >
              <SlidersHorizontal className="w-4 h-4" />
              FILTERS
              {filterCount > 0 && (
                <span className="absolute top-2 right-4 w-4 h-4 flex items-center justify-center bg-neutral-900 text-white text-[10px] rounded-full">
                  {filterCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setIsViewOpen(true)}
              className="flex items-center justify-center gap-2 py-4 text-xs font-bold tracking-widest text-neutral-800 hover:bg-neutral-50 transition-colors"
            >
              <LayoutGrid className="w-4 h-4" />
              VIEW
            </button>
          </div>
        </div>
      </div>

      {/* Drawers */}
      <Drawer isOpen={isSortOpen} onClose={() => setIsSortOpen(false)} title="Sort By">
        <div className="space-y-4 px-4">
          {[
            { label: 'Recommended', value: 'newest' },
            { label: 'Price: Low to High', value: 'price_asc' },
            { label: 'Price: High to Low', value: 'price_desc' },
            { label: 'Customer Rating', value: 'rating' }
          ].map(option => (
            <button
              key={option.value}
              onClick={() => {
                const newParams = new URLSearchParams(searchParams);
                newParams.set('sort', option.value);
                setSearchParams(newParams);
                setIsSortOpen(false);
              }}
              className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${sort === option.value || (!sort && option.value === 'newest') ? 'bg-dark-burgundy text-white font-medium' : 'bg-transparent text-gray-700 hover:bg-gray-100'}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </Drawer>

      <Drawer isOpen={isFiltersOpen} onClose={() => setIsFiltersOpen(false)} title="Filters">
        <FilterPanel onClose={() => setIsFiltersOpen(false)} facets={data?.facets} />
      </Drawer>

      <Drawer isOpen={isViewOpen} onClose={() => setIsViewOpen(false)} title="View Layout">
        <div className="space-y-4">
          <button
            onClick={() => { setView('grid'); setIsViewOpen(false); }}
            className={`w-full text-left py-3 px-4 rounded-xl font-bold transition-colors flex items-center gap-3 ${view === 'grid' ? 'bg-[#3D0324] text-white' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}`}
          >
            <LayoutGrid className="w-5 h-5" /> Grid View
          </button>
          <button
            onClick={() => { setView('list'); setIsViewOpen(false); }}
            className={`w-full text-left py-3 px-4 rounded-xl font-bold transition-colors flex items-center gap-3 ${view === 'list' ? 'bg-[#3D0324] text-white' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}`}
          >
            <span className="text-xl leading-none">☰</span> List View
          </button>
        </div>
      </Drawer>
    </div>
  );
}