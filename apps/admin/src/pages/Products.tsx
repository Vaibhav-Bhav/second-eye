import { useState, lazy, Suspense, useEffect } from 'react';
import { Link } from 'react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import type { Product, Category, Brand } from '@secondeye/types';

const ExcelImport = lazy(() => import('../components/products/ExcelImport'));

export default function Products() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
  const [page, setPage] = useState(1);
  const [showImport, setShowImport] = useState(false);
  const limit = 20;

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch products
  const { data: productsData, isLoading } = useQuery({
    queryKey: ['products', { search: debouncedSearch, categoryFilter, brandFilter, statusFilter, page }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (categoryFilter) params.set('categoryId', categoryFilter);
      if (brandFilter) params.set('brandId', brandFilter);
      if (statusFilter) params.set('isActive', statusFilter === 'active' ? 'true' : 'false');
      params.set('page', String(page));
      params.set('limit', String(limit));
      return apiClient.get<{ products: Product[]; total: number }>(
        `/products?${params.toString()}`,
      );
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
  const total = productsData?.total ?? products.length;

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
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Categories</option>
            {(categories ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.categoryName || c.category_name}</option>
            ))}
          </select>
          <select
            className="input"
            value={brandFilter}
            onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Brands</option>
            {(brands ?? []).map((b) => (
              <option key={b.id} value={b.id}>{b.brandName || b.brand_name}</option>
            ))}
          </select>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1); }}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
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
                  <tr key={product.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-neutral-50 flex items-center justify-center text-xs text-neutral-600 shrink-0">
                          {product.frameShape?.slice(0, 2).toUpperCase() ?? '??'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-neutral-900 truncate">{product.productName}</p>
                          {product.isFeatured && (
                            <span className="text-[10px] text-primary font-semibold uppercase">Featured</span>
                          )}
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
      </div>

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-center gap-2">
          <button
            className="btn-secondary text-xs"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="text-sm text-neutral-600">
            Page {page} of {Math.ceil(total / limit)}
          </span>
          <button
            className="btn-secondary text-xs"
            disabled={page >= Math.ceil(total / limit)}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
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
