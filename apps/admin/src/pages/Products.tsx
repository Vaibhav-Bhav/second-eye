import { useState, lazy, Suspense, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import type { Product, Category, Brand } from '@secondeye/types';
import QrLabelModal, { type QrLabelItem } from '../components/products/QrLabelModal';

const ExcelImport = lazy(() => import('../components/products/ExcelImport'));
const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

interface ProductsApiResponse {
  products: Product[];
  total?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}

function buildPageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export default function Products() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  const initialPage = Math.max(1, Number(searchParams.get('page')) || 1);
  const rawInitialLimit = Number(searchParams.get('limit'));
  const initialLimit = PAGE_SIZE_OPTIONS.includes(rawInitialLimit as 20 | 50 | 100)
    ? rawInitialLimit
    : 20;

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get('categoryId') || '');
  const [brandFilter, setBrandFilter] = useState(() => searchParams.get('brandId') || '');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>(() => {
    const s = searchParams.get('status');
    return s === 'active' || s === 'inactive' ? s : '';
  });
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState(initialLimit);
  const [showImport, setShowImport] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrLabelItems, setQrLabelItems] = useState<QrLabelItem[]>([]);

  // Debounce search input and reset page to 1 when search changes
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== search) {
          setPage(1);
          setSelectedProductIds(new Set());
        }
        return search;
      });
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  // Keep URL query params in sync with pagination and filters
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set('search', debouncedSearch);
    if (categoryFilter) next.set('categoryId', categoryFilter);
    if (brandFilter) next.set('brandId', brandFilter);
    if (statusFilter) next.set('status', statusFilter);
    if (page > 1) next.set('page', String(page));
    if (limit !== 20) next.set('limit', String(limit));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, categoryFilter, brandFilter, statusFilter, page, limit, setSearchParams]);

  // Fetch products
  const { data: productsData, isLoading } = useQuery({
    queryKey: ['products', { search: debouncedSearch, categoryFilter, brandFilter, statusFilter, page, limit }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (categoryFilter) params.set('categoryId', categoryFilter);
      if (brandFilter) params.set('brandId', brandFilter);
      if (statusFilter) params.set('isActive', statusFilter === 'active' ? 'true' : 'false');
      params.set('page', String(page));
      params.set('limit', String(limit));
      return apiClient.get<ProductsApiResponse>(`/products?${params.toString()}`);
    },
  });

  // Fetch categories and brands for filters
  const { data: categoriesData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiClient.get<Category[]>('/categories'),
    staleTime: 300_000,
  });
  const categories: any[] = Array.isArray(categoriesData) ? categoriesData : ((categoriesData as any)?.data ?? []);

  const { data: brandsData } = useQuery({
    queryKey: ['brands'],
    queryFn: () => apiClient.get<Brand[]>('/brands'),
    staleTime: 300_000,
  });
  const brands: any[] = Array.isArray(brandsData) ? brandsData : ((brandsData as any)?.data ?? []);

  // Archive product
  const archiveMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/products/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  const products: any[] = productsData?.products ?? (Array.isArray(productsData) ? productsData as Product[] : []);
  const total = productsData?.pagination?.total ?? productsData?.total ?? products.length;
  const totalPages = Math.max(1, productsData?.pagination?.totalPages ?? Math.ceil(total / limit));
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = total === 0 ? 0 : Math.min(page * limit, total);

  // Guard against landing on an out-of-range page (e.g. after archiving items)
  useEffect(() => {
    if (!isLoading && page > totalPages) {
      setPage(totalPages);
      setSelectedProductIds(new Set());
    }
  }, [isLoading, page, totalPages]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === page) return;
    setPage(clamped);
    setSelectedProductIds(new Set());
    tableContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLimitChange = (nextLimit: number) => {
    setLimit(nextLimit);
    setPage(1);
    setSelectedProductIds(new Set());
    tableContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Helper to open QR modal for a list of products
  const openQrModalForProducts = (targetProducts: any[]) => {
    const labelItems: QrLabelItem[] = [];
    for (const p of targetProducts) {
      const brandObj = brands.find((b: any) => b.id === (p.brandId || p.brand_id));
      const brandName =
        p.brandName ||
        p.brand_name ||
        p.brands?.name ||
        p.brands?.brand_name ||
        p.brand?.name ||
        p.brand?.brand_name ||
        brandObj?.name ||
        brandObj?.brand_name ||
        '';

      const variants = p.variants || p.product_variants || [];
      for (const v of variants) {
        const vId = v.id || v.variant_id;
        const vSku = v.sku || `${p.modelNumber || p.model_number || 'MOD'}-${v.color || 'C1'}`;
        labelItems.push({
          productId: p.id,
          productName: p.productName || p.product_name || 'Spectacle Frame',
          brandName: brandName,
          variantId: vId,
          color: v.color || 'Standard',
          frameSize: v.frameSize || v.frame_size || '',
          sku: vSku,
          sellingPrice: v.sellingPrice || v.selling_price,
          mrp: v.mrp,
        });
      }
    }
    if (labelItems.length === 0) {
      alert('No variants found for the selected product(s).');
      return;
    }
    setQrLabelItems(labelItems);
    setQrModalOpen(true);
  };

  const handleToggleSelectProduct = (productId: string) => {
    const next = new Set(selectedProductIds);
    if (next.has(productId)) {
      next.delete(productId);
    } else {
      next.add(productId);
    }
    setSelectedProductIds(next);
  };

  const handleToggleSelectAllCurrentPage = () => {
    const next = new Set(selectedProductIds);
    const allCurrentSelected = products.length > 0 && products.every((p) => next.has(p.id));
    if (allCurrentSelected) {
      for (const p of products) next.delete(p.id);
    } else {
      for (const p of products) next.add(p.id);
    }
    setSelectedProductIds(next);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 font-display">Products</h2>
          <p className="text-sm text-neutral-600">
            {total} product{total !== 1 ? 's' : ''} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Print QR Labels trigger */}
          <button
            type="button"
            className="btn-secondary text-xs !bg-emerald-50 !border-emerald-200 !text-emerald-800 hover:!bg-emerald-100 flex items-center gap-1.5"
            onClick={() => {
              if (selectedProductIds.size > 0) {
                const selected = products.filter((p) => selectedProductIds.has(p.id));
                openQrModalForProducts(selected);
              } else {
                openQrModalForProducts(products);
              }
            }}
            title="Generate and print in-store physical QR code labels (35mm x 35mm)"
          >
            <QrIcon />
            {selectedProductIds.size > 0
              ? `Print QR Labels (${selectedProductIds.size})`
              : 'Print QR Labels (All)'}
          </button>
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => setShowImport((s) => !s)}
          >
            <UploadIcon />
            {showImport ? 'Hide Import' : 'Import from Excel'}
          </button>
          <Link to="/products/new" className="btn-primary">
            <PlusIcon />
            Add Product
          </Link>
        </div>
      </div>

      {/* Bulk action notification bar when products are selected */}
      {selectedProductIds.size > 0 && (
        <div className="card p-3 bg-neutral-900 text-white flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-emerald-400">✓ {selectedProductIds.size}</span>
            <span>product{selectedProductIds.size > 1 ? 's' : ''} selected</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const selected = products.filter((p) => selectedProductIds.has(p.id));
                openQrModalForProducts(selected);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold text-xs text-white transition-colors flex items-center gap-1.5"
            >
              <QrIcon />
              Print QR Stickers
            </button>
            <button
              type="button"
              onClick={() => setSelectedProductIds(new Set())}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs transition-colors"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Excel import panel */}
      {showImport && (
        <Suspense
          fallback={
            <div className="card p-8 flex items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          }
        >
          <ExcelImport onClose={() => setShowImport(false)} />
        </Suspense>
      )}

      {/* Filters */}
      <div className="card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            className="input"
            placeholder="Search by name or model…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <select
            className="input"
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); setSelectedProductIds(new Set()); }}
          >
            <option value="">All Categories</option>
            {(categories ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.categoryName || c.category_name}</option>
            ))}
          </select>
          <select
            className="input"
            value={brandFilter}
            onChange={(e) => { setBrandFilter(e.target.value); setPage(1); setSelectedProductIds(new Set()); }}
          >
            <option value="">All Brands</option>
            {(brands ?? []).map((b) => (
              <option key={b.id} value={b.id}>{b.brandName || b.brand_name}</option>
            ))}
          </select>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1); setSelectedProductIds(new Set()); }}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div ref={tableContainerRef} className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-14 w-14 rounded-full bg-neutral-50 flex items-center justify-center text-2xl mb-3">
              🏷️
            </div>
            <p className="text-sm text-neutral-600">No products found.</p>
            <Link to="/products/new" className="btn-primary mt-4">
              Add your first product
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="w-10 px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={products.length > 0 && products.every((p) => selectedProductIds.has(p.id))}
                      onChange={handleToggleSelectAllCurrentPage}
                      className="rounded border-neutral-300 text-primary focus:ring-primary"
                      title="Select all on this page"
                    />
                  </th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Product</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Model #</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Category</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Gender</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Variants</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Rating</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Status</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {products.map((product) => (
                  <tr
                    key={product.id}
                    className={`hover:bg-neutral-50/50 transition-colors ${
                      selectedProductIds.has(product.id) ? 'bg-primary/5' : ''
                    }`}
                  >
                    <td className="w-10 px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedProductIds.has(product.id)}
                        onChange={() => handleToggleSelectProduct(product.id)}
                        className="rounded border-neutral-300 text-primary focus:ring-primary"
                      />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-neutral-50 flex items-center justify-center text-xs text-neutral-600 shrink-0">
                          {product.frameShape?.slice(0, 2).toUpperCase() ?? '??'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-neutral-900 truncate">{product.productName}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {product.isFeatured && (
                              <span className="text-[10px] text-primary font-semibold uppercase">Featured</span>
                            )}
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-medium">
                              {Number(product.gstRate ?? product.gst_rate ?? 5)}% GST
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-neutral-600 font-mono text-xs">{product.modelNumber}</td>
                    <td className="px-5 py-3 text-neutral-600">{product.frameShape}</td>
                    <td className="px-5 py-3 text-neutral-600">{product.gender ?? 'Unisex'}</td>
                    <td className="px-5 py-3 text-center">
                      <span className="badge-neutral">{product.variants?.length ?? '–'}</span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      {product.reviewCount > 0 ? (
                        <span className="text-neutral-900">
                          ⭐ {(product.averageRating || product.average_rating || 0).toFixed(1)}
                          <span className="text-neutral-600 text-xs ml-1">({product.reviewCount || product.review_count || 0})</span>
                        </span>
                      ) : (
                        <span className="text-neutral-600 text-xs">No reviews</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={product.isActive ? 'badge-success' : 'badge-neutral'}>
                        {product.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="btn-ghost text-xs !px-2 !py-1 text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 flex items-center gap-1"
                          onClick={() => openQrModalForProducts([product])}
                          title="Print QR stickers for this frame"
                        >
                          <QrIcon />
                          <span>QR</span>
                        </button>
                        <Link
                          to={`/products/${product.id}/edit`}
                          className="btn-ghost text-xs !px-2 !py-1"
                        >
                          Edit
                        </Link>
                        <button
                          className="btn-ghost text-xs !px-2 !py-1 text-error hover:text-error"
                          onClick={() => {
                            if (confirm(`Archive "${product.productName}"?`)) {
                              archiveMutation.mutate(product.id);
                            }
                          }}
                        >
                          Archive
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* Pagination Footer */}
        {!isLoading && total > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-neutral-300/40 bg-neutral-50/40 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-600">
              <span>
                Showing <span className="font-semibold text-neutral-900">{startItem}&ndash;{endItem}</span> of{' '}
                <span className="font-semibold text-neutral-900">{total}</span> products
              </span>
              <label className="inline-flex items-center gap-2">
                <span>Per page:</span>
                <select
                  value={limit}
                  onChange={(e) => handleLimitChange(Number(e.target.value))}
                  className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-900 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="btn-secondary !px-3 !py-1.5 text-xs"
                disabled={page <= 1}
                onClick={() => handlePageChange(page - 1)}
              >
                Previous
              </button>

              {buildPageNumbers(page, totalPages).map((item, idx) =>
                item === 'ellipsis' ? (
                  <span key={`ellipsis-${idx}`} className="px-2 text-xs text-neutral-500">
                    &hellip;
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handlePageChange(item)}
                    className={`min-w-[32px] h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      item === page
                        ? 'bg-primary text-white shadow-sm'
                        : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                className="btn-secondary !px-3 !py-1.5 text-xs"
                disabled={page >= totalPages}
                onClick={() => handlePageChange(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* QR Label Print Modal */}
      <QrLabelModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        items={qrLabelItems}
      />
    </div>
  );
}

function PlusIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 13.5 9.375v-4.5Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 6.75h.008v.008H6.75V6.75ZM6.75 16.5h.008v.008H6.75V16.5ZM16.5 6.75h.008v.008H16.5V6.75ZM13.5 13.5h3v3h-3v-3ZM13.5 19.5h3v1.5h-3v-1.5ZM19.5 13.5h1.5v3h-1.5v-3ZM19.5 19.5h1.5v1.5h-1.5v-1.5Z" />
    </svg>
  );
}
