import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Heart, SlidersHorizontal, ArrowUpDown, LayoutGrid, Scale, ShoppingBag } from 'lucide-react';
import { supabase } from '../lib/supabase';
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

  const [activeTab, setActiveTab] = useState('All');
  const tabs = ['All', 'Essential', 'Premium', 'Sale'];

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

  const { addItem } = useCart();
  const { toggleProduct, selectedProducts } = useCompare();

  const { data: products, isLoading, isError, error } = useQuery({
    queryKey: ['ui-products', categoryId, gender, frameShape, activeTab, frameSize, brand, frameColor, frameType, material, priceRange, sort],
    queryFn: async () => {
      console.log('--- FETCHING PRODUCTS FROM SUPABASE ---');
      console.log('Filters:', { categoryId, gender, frameShape, activeTab });
      
      let query = supabase
        .from('products')
        .select(`
          *,
          brands (*),
          categories (*),
          product_variants!inner (
            *,
            product_images (*)
          )
        `)
        .eq('is_active', true);

      // Bulletproof Filter Logic (ilike for text to prevent case sensitivity issues)
      const parseList = (str: string | null) => str ? str.split(',').map(s => s.trim()).filter(Boolean) : [];
      
      const cats = parseList(categoryId);
      if (cats.length > 0) {
        query = query.or(cats.map(c => `category_name.ilike.%${c}%`).join(','), { foreignTable: 'categories' });
      }
      
      const genders = parseList(gender);
      if (genders.length > 0) {
        query = query.or(genders.map(g => `gender.ilike.%${g}%`).join(','));
      }
      
      const shapes = parseList(frameShape);
      if (shapes.length > 0) {
        query = query.or(shapes.map(s => `frame_shape.ilike.%${s}%`).join(','));
      }
      
      const sizes = parseList(frameSize);
      if (sizes.length > 0) {
        query = query.or(sizes.map(s => `frame_size.ilike.%${s}%`).join(','), { foreignTable: 'product_variants' });
      }
      
      const brandsList = parseList(brand);
      if (brandsList.length > 0) {
        query = query.or(brandsList.map(b => `brand_name.ilike.%${b}%`).join(','), { foreignTable: 'brands' });
      }
      
      const colors = parseList(frameColor);
      if (colors.length > 0) {
        query = query.or(colors.map(c => `color.ilike.%${c}%`).join(','), { foreignTable: 'product_variants' });
      }
      
      const types = parseList(frameType);
      if (types.length > 0) {
        query = query.or(types.map(t => `frame_type.ilike.%${t}%`).join(','));
      }
      
      const materials = parseList(material);
      if (materials.length > 0) {
        query = query.or(materials.map(m => `frame_material.ilike.%${m}%`).join(','));
      }
      
      const prices = parseList(priceRange);
      if (prices.length > 0) {
        const priceConditions = prices.map(p => {
          if (p === 'Under ₹1000') return 'selling_price.lt.1000';
          if (p === '₹1000 - ₹1999') return 'and(selling_price.gte.1000,selling_price.lte.1999)';
          if (p === '₹2000 - ₹2999') return 'and(selling_price.gte.2000,selling_price.lte.2999)';
          if (p === '₹3000 & Above') return 'selling_price.gte.3000';
          return '';
        }).filter(Boolean);
        
        if (priceConditions.length > 0) {
          query = query.or(priceConditions.join(','), { foreignTable: 'product_variants' });
        }
      }
      
      if (activeTab === 'Sale') {
        query = query.eq('is_featured', true);
      }
      
      // Apply sorting
      if (sort === 'Price: Low to High') {
        // PostgREST sorting on related tables is tricky without inner join, 
        // fallback to sorting after fetch or order by primary table fields
        // Since we map price from variant, we will sort in memory below
      } else if (sort === 'Customer Rating') {
        query = query.order('average_rating', { ascending: false, nullsFirst: false });
      } else {
        // Recommended default
        query = query.order('created_at', { ascending: false });
      }

      const { data, error } = await query;
      
      console.log("Supabase Fetch Result:", { data, error });

      if (error) {
        console.error("Supabase Error:", error);
        throw error;
      }

      const productsList = data || [];

      const mapped = productsList.map((row: any) => {
        const variants = row.product_variants || [];
        const firstVariant = variants[0] || {};
        const images = firstVariant.product_images || [];
        const primaryImg = images.find((i: any) => i.is_primary)?.image_url || images[0]?.image_url || 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';
        
        const price = firstVariant.selling_price || 0;
        const originalPrice = firstVariant.mrp || 0;
        const discount = originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
        
        const colors = [...new Set(variants.map((v: any) => v.color).filter(Boolean))] as string[];

        return {
          id: row.id,
          name: row.product_name,
          brand: row.brands?.brand_name || 'Unknown Brand',
          price,
          originalPrice,
          discount,
          rating: row.average_rating || 4.5,
          reviewCount: row.review_count || 12,
          frameWidth: firstVariant.frame_size || '135mm',
          faceWidth: 'Medium',
          colors,
          category: row.categories?.category_name || 'Category',
          gender: row.gender || 'Unisex',
          shape: row.frame_shape || 'SQUARE',
          tags: row.is_featured ? ['Bestseller'] : [],
          imageUrl: primaryImg,
          _raw: {
            id: row.id,
            categoryId: row.category_id,
            brandId: row.brand_id,
            productName: row.product_name,
            gender: row.gender,
            frameShape: row.frame_shape,
            frameMaterial: row.frame_material,
            frameType: row.frame_type,
            averageRating: row.average_rating || 0,
            reviewCount: row.review_count || 0,
            variants: variants.map((v: any) => ({
              id: v.id,
              color: v.color,
              frameSize: v.frame_size,
              sku: v.sku,
              sellingPrice: v.selling_price,
              mrp: v.mrp,
              isActive: v.is_active,
              images: (v.product_images || []).map((img: any) => ({
                id: img.id,
                imageUrl: img.image_url,
                isPrimary: img.is_primary
              }))
            }))
          },
          defaultVariantId: firstVariant.id
        } as UIProduct;
      });
      
      if (sort === 'Price: Low to High') {
        mapped.sort((a: UIProduct, b: UIProduct) => a.price - b.price);
      } else if (sort === 'Price: High to Low') {
        mapped.sort((a: UIProduct, b: UIProduct) => b.price - a.price);
      }
      
      return mapped;
    }
  });

  const filterCount = [categoryId, gender, frameShape, frameSize, brand, frameColor, frameType, material, priceRange]
    .filter(Boolean)
    .reduce((acc, curr) => acc + (curr ? curr.split(',').length : 0), 0);

  return (
    <div className="bg-[#F5F2E8] min-h-screen pb-40">
      {/* Top Navigation Tabs */}
      <div className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-neutral-100 shadow-sm">
        <div className="flex overflow-x-auto no-scrollbar px-4 py-3 gap-2 max-w-[1440px] mx-auto">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap px-5 py-2 text-xs font-bold uppercase tracking-widest transition-all rounded-full ${
                activeTab === tab 
                  ? 'bg-neutral-900 text-white shadow-md' 
                  : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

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
              <div key={i} className="animate-pulse flex flex-col bg-white rounded-3xl p-4 h-96 border border-[#3A4A52]/10" />
            ))}
          </div>
        ) : products && products.length > 0 ? (
          <div className={`grid gap-8 ${view === 'grid' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'grid-cols-1'}`}>
            {products.map((product: UIProduct) => (
              <Link to={`/products/${product.id}`} key={product.id} className={`group flex bg-white rounded-2xl overflow-hidden border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300 relative ${view === 'grid' ? 'flex-col' : 'flex-row h-56'}`}>
                
                {/* Image Area - Edge-to-Edge */}
                <div className={`relative bg-[#F5F2E8] flex items-center justify-center overflow-hidden ${view === 'grid' ? 'aspect-square' : 'w-1/3 min-w-[200px]'}`}>
                  {/* Compare Overlay (Top Left) */}
                  <button 
                    onClick={(e) => { 
                      e.preventDefault(); 
                      e.stopPropagation(); 
                      toggleProduct(product._raw);
                    }} 
                    className={`absolute top-3 left-3 z-10 rounded-full p-2 transition-colors shadow-sm ${
                      selectedProducts.some(p => p.id === product.id)
                        ? 'bg-[#3B062C] text-white hover:bg-[#5B3A48]'
                        : 'bg-white/80 text-[#3B062C] hover:bg-[#3B062C] hover:text-white'
                    }`}
                    title="Compare"
                  >
                    <Scale className="w-4 h-4" />
                  </button>

                  {/* Add to Cart Overlay (Bottom Right on Image) */}
                  <button 
                    onClick={(e) => { 
                      e.preventDefault(); 
                      e.stopPropagation();
                      if (product.defaultVariantId) {
                        addItem({
                          variantId: product.defaultVariantId,
                          quantity: 1,
                          variant: {
                            id: product.defaultVariantId,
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
                      } else {
                        toast.error('Product is out of stock.');
                      }
                    }} 
                    className="absolute bottom-3 right-3 z-10 bg-white text-[#3B062C] rounded-full p-2.5 hover:bg-neutral-100 transition-colors shadow-md"
                    title="Add to Cart"
                  >
                    <ShoppingBag className="w-5 h-5" />
                  </button>

                  <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover mix-blend-multiply group-hover:scale-105 transition-transform duration-500" />
                </div>

                {/* Details Area - Soft Beige */}
                <div className="p-4 flex flex-col flex-1 bg-[#F5F2E8]">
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
                        <div key={i} className="w-4 h-4 rounded-full border-2 border-[#F5F2E8] shadow-sm" style={{ backgroundColor: color.toLowerCase() }} title={color} />
                      ))}
                      {product.colors.length > 3 && (
                        <div className="w-4 h-4 rounded-full border-2 border-[#F5F2E8] bg-neutral-200 flex items-center justify-center text-[7px] font-bold text-neutral-600 shadow-sm">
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
             <div className="w-16 h-16 bg-[#3A4A52]/5 rounded-full flex items-center justify-center mb-4">
               <span className="text-2xl">👓</span>
             </div>
             <h3 className="font-display font-bold text-xl text-[#3A4A52] mb-2">No frames found</h3>
             <p className="text-[#3A4A52]/60 text-sm max-w-xs mb-6">We couldn't find any products matching your current filters. Try removing some filters to see more results.</p>
             <button 
               onClick={handleClearFilters}
               className="rounded-full bg-[#3B062C] px-8 py-3 text-sm font-bold tracking-wide text-[#F5F2E8] shadow-sm hover:bg-[#3B062C]/90 transition-colors"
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
        <div className="space-y-4">
          {['Recommended', 'Price: Low to High', 'Price: High to Low', 'Customer Rating'].map(option => (
            <button 
              key={option}
              onClick={() => {
                const newParams = new URLSearchParams(searchParams);
                newParams.set('sort', option);
                setSearchParams(newParams);
                setIsSortOpen(false);
              }}
              className={`w-full text-left py-3 px-4 rounded-xl font-bold transition-colors ${sort === option || (!sort && option === 'Recommended') ? 'bg-[#3B062C] text-white' : 'text-[#3A4A52]/70 hover:bg-[#3A4A52]/5 hover:text-[#3A4A52]'}`}
            >
              {option}
            </button>
          ))}
        </div>
      </Drawer>

      <Drawer isOpen={isFiltersOpen} onClose={() => setIsFiltersOpen(false)} title="Filters">
        <FilterPanel onClose={() => setIsFiltersOpen(false)} />
      </Drawer>

      <Drawer isOpen={isViewOpen} onClose={() => setIsViewOpen(false)} title="View Layout">
        <div className="space-y-4">
          <button 
            onClick={() => { setView('grid'); setIsViewOpen(false); }}
            className={`w-full text-left py-3 px-4 rounded-xl font-bold transition-colors flex items-center gap-3 ${view === 'grid' ? 'bg-[#3B062C] text-white' : 'text-[#3A4A52]/70 hover:bg-[#3A4A52]/5 hover:text-[#3A4A52]'}`}
          >
            <LayoutGrid className="w-5 h-5" /> Grid View
          </button>
          <button 
            onClick={() => { setView('list'); setIsViewOpen(false); }}
            className={`w-full text-left py-3 px-4 rounded-xl font-bold transition-colors flex items-center gap-3 ${view === 'list' ? 'bg-[#3B062C] text-white' : 'text-[#3A4A52]/70 hover:bg-[#3A4A52]/5 hover:text-[#3A4A52]'}`}
          >
            <span className="text-xl leading-none">☰</span> List View
          </button>
        </div>
      </Drawer>
    </div>
  );
}