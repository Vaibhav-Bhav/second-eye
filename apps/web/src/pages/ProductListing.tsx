import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import ProductCard from '../components/product/ProductCard';
import type { Product, Category, Brand } from '@secondeye/types';

interface ProductListResponse {
  products: Product[];
  facets: {
    categories: Record<string, number>;
    brands: Record<string, number>;
    genders: Record<string, number>;
    frameShapes: Record<string, number>;
    colors: Record<string, number>;
    priceRanges: Record<string, number>;
  };
  pagination: { page: number; limit: number; total: number; totalPages: number; hasMore: boolean };
}

// Inline Carets for Accordion
const CaretDown = () => (
  <svg className="w-4 h-4 text-[#3A4A52]/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
);
const CaretUp = () => (
  <svg className="w-4 h-4 text-[#3A4A52]/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
  </svg>
);

function FilterAccordion({ title, children, defaultOpen = true }: { title: string, children: React.ReactNode, defaultOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[#3A4A52]/15 py-4">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between text-sm font-bold text-[#3A4A52] uppercase tracking-wider"
      >
        {title}
        {isOpen ? <CaretUp /> : <CaretDown />}
      </button>
      {isOpen && (
        <div className="mt-4 flex flex-col gap-3">
          {children}
        </div>
      )}
    </div>
  );
}

function FilterOption({
  label,
  count,
  isSelected,
  onClick
}: {
  label: string;
  count?: number;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button 
      onClick={onClick}
      className="flex w-full items-center justify-between text-sm group pr-4"
    >
      <div className="flex items-center gap-3">
        {/* Checkbox — Burgundy when selected */}
        <div className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
          isSelected
            ? 'bg-[#3B062C] border-[#3B062C]'
            : 'border-[#3A4A52]/30 group-hover:border-[#3B062C]'
        }`}>
          {isSelected && (
            <svg className="h-3 w-3 text-[#F5F2E8]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
        <span className={`${isSelected ? 'font-bold text-[#3B062C]' : 'text-[#3A4A52]/80 group-hover:text-[#3B062C]'}`}>
          {label}
        </span>
      </div>
      {count !== undefined && count > 0 && (
        <span className="text-xs text-[#3A4A52]/40">{count}</span>
      )}
    </button>
  );
}

export default function ProductListing() {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryId = searchParams.get('category');
  const searchQuery = searchParams.get('q');
  const gender = searchParams.get('gender');
  const frameShape = searchParams.get('frameShape');
  const brand = searchParams.get('brand');
  const color = searchParams.get('color');
  const price = searchParams.get('price');
  const page = searchParams.get('page');

  // Local state for sidebar filters
  const [localFilters, setLocalFilters] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const filters: Record<string, string[]> = {};
    searchParams.forEach((value, key) => {
       if (key !== 'q' && key !== 'page') {
         filters[key] = value.split(',').filter(Boolean);
       }
    });
    setLocalFilters(filters);
  }, [searchParams]);

  const toggleFilter = (key: string, value: string) => {
    setLocalFilters(prev => {
      const current = prev[key] || [];
      const index = current.findIndex(v => v.toLowerCase() === value.toLowerCase());
      let nextVals;
      if (index >= 0) {
        nextVals = current.filter((_, i) => i !== index);
      } else {
        nextVals = [...current, value];
      }
      return { ...prev, [key]: nextVals };
    });
  };

  const applyFilters = () => {
    const newParams = new URLSearchParams(searchParams);
    ['category', 'gender', 'frameShape', 'brand', 'color', 'price'].forEach(k => newParams.delete(k));
    
    for (const [k, vals] of Object.entries(localFilters)) {
       if (vals.length > 0) {
          newParams.set(k, vals.join(','));
       }
    }
    newParams.delete('page');
    setSearchParams(newParams);
  };

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiClient.get<Category[]>('/categories'),
    staleTime: 300_000,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands'],
    queryFn: () => apiClient.get<Brand[]>('/brands'),
    staleTime: 300_000,
  });

  const { data: productData, isLoading } = useQuery({
    queryKey: ['products', categoryId, searchQuery, gender, frameShape, brand, color, price, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (categoryId) params.append('category', categoryId);
      if (searchQuery) params.append('q', searchQuery);
      if (gender) params.append('gender', gender);
      if (frameShape) params.append('frameShape', frameShape);
      if (brand) params.append('brand', brand);
      if (color) params.append('color', color);
      if (price) params.append('price', price);
      if (page) params.append('page', page);
      return apiClient.get<ProductListResponse>(`/products?${params.toString()}`);
    },
  });

  const currentPage = Number(page) || 1;
  const totalPages = productData?.pagination.totalPages || 1;
  const hasMore = productData?.pagination.hasMore;

  const goToPage = (p: number) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set('page', p.toString());
    setSearchParams(newParams);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-[#F5F2E8] min-h-screen w-full">
      <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8">
        {/* Header / Breadcrumbs */}
        <div className="mb-8 border-b border-[#3A4A52]/15 pb-4">
          <h1 className="font-display text-3xl font-bold text-[#3A4A52] capitalize">
            {searchQuery ? `Search: "${searchQuery}"` : 'Eyewear Collection'}
          </h1>
          <p className="mt-2 text-sm text-[#3A4A52]/60 font-bold">
            {productData?.pagination.total || 0} Products found
          </p>
        </div>

        <div className="flex flex-col gap-8 md:flex-row">
          {/* Sidebar Filters */}
          <aside className="w-full md:w-72 shrink-0 relative">
            <div className="md:sticky md:top-24 flex flex-col md:max-h-[calc(100vh-8rem)] bg-[#F5F2E8] rounded-lg shadow-sm border border-[#3A4A52]/20 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 space-y-1 no-scrollbar">
              
              <FilterAccordion title="Categories" defaultOpen>
                {categories?.map((cat) => {
                  const catName = ((cat as any).category_name || cat.categoryName);
                  const isSelected = (localFilters.category || []).map(v => v.toLowerCase()).includes(catName.toLowerCase()) || 
                                     (localFilters.category || []).map(v => v.toLowerCase()).includes(cat.id.toLowerCase());
                  const toggleValue = isSelected && (localFilters.category || []).find(v => v.toLowerCase() === catName.toLowerCase()) ? catName : cat.id;

                  return (
                    <FilterOption 
                      key={cat.id}
                      label={catName}
                      count={productData?.facets?.categories?.[cat.id] || 0}
                      isSelected={isSelected}
                      onClick={() => toggleFilter('category', toggleValue)}
                    />
                  );
                })}
              </FilterAccordion>

              <FilterAccordion title="Gender" defaultOpen>
                {['Men', 'Women', 'Unisex', 'Kids'].map((g) => {
                  const isSelected = (localFilters.gender || []).map(v => v.toLowerCase()).includes(g.toLowerCase());
                  const toggleValue = isSelected && (localFilters.gender || []).find(v => v.toLowerCase() === g.toLowerCase()) ? g.toLowerCase() : g;
                  return (
                    <FilterOption 
                      key={g}
                      label={g}
                      count={productData?.facets?.genders?.[g] || 0}
                      isSelected={isSelected}
                      onClick={() => toggleFilter('gender', toggleValue)}
                    />
                  );
                })}
              </FilterAccordion>

              <FilterAccordion title="Frame Shape">
                {['Rectangle', 'Round', 'Aviator', 'Wayfarer', 'Cat Eye', 'Oval'].map((shape) => {
                  const isSelected = (localFilters.frameShape || []).map(v => v.toLowerCase()).includes(shape.toLowerCase());
                  const toggleValue = isSelected && (localFilters.frameShape || []).find(v => v.toLowerCase() === shape.toLowerCase()) ? shape.toLowerCase() : shape;
                  return (
                    <FilterOption 
                      key={shape}
                      label={shape}
                      count={productData?.facets?.frameShapes?.[shape] || 0}
                      isSelected={isSelected}
                      onClick={() => toggleFilter('frameShape', toggleValue)}
                    />
                  );
                })}
              </FilterAccordion>

              <FilterAccordion title="Brand">
                {brands?.map((b) => {
                  const brandName = ((b as any).brand_name || b.brandName);
                  const isSelected = (localFilters.brand || []).map(v => v.toLowerCase()).includes(b.id.toLowerCase());
                  return (
                    <FilterOption 
                      key={b.id}
                      label={brandName}
                      count={productData?.facets?.brands?.[b.id] || 0}
                      isSelected={isSelected}
                      onClick={() => toggleFilter('brand', b.id)}
                    />
                  );
                })}
              </FilterAccordion>

              <FilterAccordion title="Colour">
                {['Black', 'Blue', 'Brown', 'Gold', 'Silver', 'Transparent', 'Multi'].map((c) => {
                  const isSelected = (localFilters.color || []).map(v => v.toLowerCase()).includes(c.toLowerCase());
                  const toggleValue = isSelected && (localFilters.color || []).find(v => v.toLowerCase() === c.toLowerCase()) ? c.toLowerCase() : c;
                  const titleColor = c.charAt(0).toUpperCase() + c.slice(1);
                  return (
                    <FilterOption 
                      key={c}
                      label={c}
                      count={productData?.facets?.colors?.[titleColor] || 0}
                      isSelected={isSelected}
                      onClick={() => toggleFilter('color', toggleValue)}
                    />
                  );
                })}
              </FilterAccordion>

              <FilterAccordion title="Price Range">
                {[
                  { label: 'Under ₹1000', value: '0-1000' },
                  { label: '₹1000 - ₹2000', value: '1000-2000' },
                  { label: 'Over ₹2000', value: '2000-null' },
                ].map((range, idx) => {
                  const isSelected = (localFilters.price || []).map(v => v.toLowerCase()).includes(range.value.toLowerCase());
                  const toggleValue = isSelected && (localFilters.price || []).find(v => v.toLowerCase() === range.value.toLowerCase()) ? range.value.toLowerCase() : range.value;
                  return (
                    <FilterOption 
                      key={idx}
                      label={range.label}
                      count={productData?.facets?.priceRanges?.[range.label] || 0}
                      isSelected={isSelected}
                      onClick={() => toggleFilter('price', toggleValue)}
                    />
                  );
                })}
              </FilterAccordion>
              </div>
              
              {/* Apply Filters — Burgundy bg, Gold text/border */}
              <div className="sticky bottom-0 bg-[#F5F2E8] border-t border-[#3A4A52]/15 p-4 z-10 w-full shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <button 
                  onClick={applyFilters}
                  className="w-full bg-[#3B062C] text-[#D4AF37] border border-[#D4AF37]/40 font-bold py-3.5 rounded-full shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2 tracking-wider uppercase text-sm"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1">
            {isLoading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-80 animate-pulse rounded-lg bg-[#3A4A52]/10" />
                ))}
              </div>
            ) : productData?.products?.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#3A4A52]/20">
                <p className="text-lg font-medium text-[#3A4A52]/70">No products found</p>
                <p className="text-sm text-[#3A4A52]/50">Try adjusting your filters.</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {productData?.products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
                
                {/* Pagination Controls */}
                {totalPages > 1 && (
                  <div className="mt-16 flex items-center justify-center gap-4">
                    <button 
                      disabled={currentPage <= 1}
                      onClick={() => goToPage(currentPage - 1)}
                      className="px-5 py-2.5 rounded-full border border-[#3A4A52]/20 font-bold text-sm text-[#3A4A52] disabled:opacity-50 disabled:cursor-not-allowed hover:border-[#3B062C] hover:text-[#3B062C] transition-colors"
                    >
                      Previous
                    </button>
                    <span className="px-4 py-2 font-bold text-sm text-[#3A4A52]/60">Page {currentPage} of {totalPages}</span>
                    <button 
                      disabled={!hasMore}
                      onClick={() => goToPage(currentPage + 1)}
                      className="px-5 py-2.5 rounded-full border border-[#3A4A52]/20 font-bold text-sm text-[#3A4A52] disabled:opacity-50 disabled:cursor-not-allowed hover:border-[#3B062C] hover:text-[#3B062C] transition-colors"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}