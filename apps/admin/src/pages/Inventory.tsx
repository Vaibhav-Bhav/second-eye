import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { inventoryAdjustmentSchema, stockReceiveSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { InventoryTransaction } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';
import type { z } from 'zod';
import QrLabelModal, { type QrLabelItem } from '../components/products/QrLabelModal';

type AdjustmentForm = z.infer<typeof inventoryAdjustmentSchema>;
type ReceiveForm = z.infer<typeof stockReceiveSchema>;

interface InventoryRow {
  id: string | null;
  branch_id: string | null;
  branch_name: string;
  variant_id: string;
  product_id?: string;
  sku: string;
  color: string;
  product_name: string;
  model_number: string;
  available_quantity: number;
  reserved_quantity: number;
  selling_price?: number;
}

export default function Inventory() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive' | 'archived'>('active');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ type: 'receive' | 'adjust' | 'history'; item?: InventoryRow } | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrLabelItems, setQrLabelItems] = useState<QrLabelItem[]>([]);

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const { data, isLoading } = useQuery({
    queryKey: ['inventory', { search: debouncedSearch, branchFilter, categoryFilter, brandFilter, statusFilter, page }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (branchFilter) params.set('branchId', branchFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (brandFilter) params.set('brand', brandFilter);
      if (statusFilter) params.set('status', statusFilter);
      params.set('page', String(page));
      params.set('limit', '30');
      return apiClient.get<{ items: InventoryRow[]; total: number }>(
        `/inventory?${params.toString()}`,
      );
    },
  });

  const { data: allBranches } = useQuery({
    queryKey: ['all-branches'],
    queryFn: async () => {
      const { data, error } = await supabase.from('branches').select('id, branch_name').eq('is_active', true);
      if (error) throw error;
      return data;
    },
    staleTime: 300_000,
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiClient.get<any[]>('/categories'),
    staleTime: 300_000,
  });
  const categories: any[] = Array.isArray(categoriesData) ? categoriesData : ((categoriesData as any)?.data ?? []);

  const { data: brandsData } = useQuery({
    queryKey: ['brands'],
    queryFn: () => apiClient.get<any[]>('/brands'),
    staleTime: 300_000,
  });
  const brands: any[] = Array.isArray(brandsData) ? brandsData : ((brandsData as any)?.data ?? []);

  const items: any[] = Array.isArray(data) ? data : (data?.items ?? (data as any)?.data?.items ?? []);
  const total = Array.isArray(data) ? data.length : (data?.total ?? (data as any)?.data?.total ?? 0);

  const openQrModalForInventoryItems = (targetItems: InventoryRow[]) => {
    const labelItems: QrLabelItem[] = targetItems
      .filter((it) => it.variant_id || (it as any).variantId)
      .map((item) => ({
        productId: item.product_id || (item as any).productId || '',
        productName: item.product_name || (item as any).productName || 'Spectacle Frame',
        brandName: (item as any).brand_name || (item as any).brandName || (item as any).brand || '',
        variantId: item.variant_id || (item as any).variantId,
        color: item.color || 'Standard',
        sku: item.sku || `${item.model_number}-${item.color}`,
        sellingPrice: item.selling_price,
      }));
    if (labelItems.length === 0) return;
    setQrLabelItems(labelItems);
    setQrModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 font-display">Inventory</h2>
          <p className="text-sm text-neutral-600">
            {total} item{total !== 1 ? 's' : ''} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn-secondary text-sm !bg-emerald-50 !border-emerald-200 !text-emerald-800 hover:!bg-emerald-100 flex items-center gap-1.5"
            onClick={() => openQrModalForInventoryItems(items)}
            title="Print QR labels for listed inventory items"
          >
            <span>🏷️</span>
            <span>Print QR Labels</span>
          </button>
          <button className="btn-primary text-sm" onClick={() => setModal({ type: 'receive' })}>
            📦 Receive Stock
          </button>
          <button className="btn-secondary text-sm" onClick={() => setModal({ type: 'adjust' })}>
            ⚙️ Adjust Stock
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            className="input"
            placeholder="Search by SKU or name..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <select
            className="input"
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Categories</option>
            {categories.map((c: any) => (
              <option key={c.id} value={c.id}>{c.category_name || c.categoryName}</option>
            ))}
          </select>
          <select
            className="input"
            value={brandFilter}
            onChange={(e) => { setBrandFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Brands</option>
            {brands.map((b: any) => (
              <option key={b.id} value={b.id}>{b.brand_name || b.brandName}</option>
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
            <option value="archived">Archived</option>
          </select>
          {user?.role === 'Owner' && (
            <select
              className="input"
              value={branchFilter}
              onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }}
            >
              <option value="">All Branches</option>
              {allBranches?.map((b: any) => (
                <option key={b.id} value={b.id}>{b.branch_name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <p className="text-sm text-neutral-600">No inventory records found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Product</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">SKU</th>
                  {user?.role === 'Owner' && <th className="text-left px-5 py-3 font-medium text-neutral-600">Branch</th>}
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Available</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Reserved</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {items.map((item) => {
                  const key = item.id ?? `${item.variant_id}-${item.branch_id ?? 'all'}`;
                  const available = item.available_quantity ?? 0;
                  const reserved = item.reserved_quantity ?? 0;
                  
                  return (
                    <tr key={key} className={`hover:bg-neutral-50/50 transition-colors ${available <= 5 ? 'bg-warning-light/30' : ''}`}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-neutral-900">{item.product_name || 'Unknown'}</p>
                        <p className="text-xs text-neutral-600">{item.color}</p>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-neutral-600">{item.sku || 'N/A'}</td>
                      {user?.role === 'Owner' && <td className="px-5 py-3 text-neutral-600">{item.branch_name || 'N/A'}</td>}
                      <td className="px-5 py-3 text-center">
                        <span className={`font-semibold ${available === 0 ? 'text-error' : available <= 5 ? 'text-warning' : 'text-neutral-900'}`}>
                          {available}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-center text-neutral-600">{reserved}</td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            className="btn-ghost text-xs !px-2 !py-1 text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"
                            onClick={() => openQrModalForInventoryItems([item])}
                            title="Print QR sticker tag for this variant"
                          >
                            🏷️ QR
                          </button>
                          <button
                            className="btn-ghost text-xs !px-2 !py-1"
                            onClick={() => setModal({ type: 'history', item })}
                            disabled={!item.id}
                            title={!item.id ? 'No transactions yet' : ''}
                          >
                            History
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {total > 30 && (
        <div className="flex items-center justify-center gap-2">
          <button className="btn-secondary text-xs" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="text-sm text-neutral-600">Page {page} of {Math.ceil(total / 30)}</span>
          <button className="btn-secondary text-xs" disabled={page >= Math.ceil(total / 30)} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {/* Modals */}
      {modal?.type === 'receive' && (
        <ReceiveStockModal onClose={() => setModal(null)} />
      )}
      {modal?.type === 'adjust' && (
        <AdjustStockModal onClose={() => setModal(null)} />
      )}
      {modal?.type === 'history' && modal.item && (
        <TransactionHistoryModal item={modal.item} onClose={() => setModal(null)} />
      )}

      {/* In-Store QR Label Print Modal */}
      <QrLabelModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        items={qrLabelItems}
      />
    </div>
  );
}

/* ---- Receive Stock Modal ---- */
function ReceiveStockModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ReceiveForm>({
    resolver: zodResolver(stockReceiveSchema),
  });

  const mutation = useMutation({
    mutationFn: (data: ReceiveForm) => apiClient.post('/inventory/receive-stock', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['inventory'] }); onClose(); },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed'),
  });

  const { data: branches } = useQuery({
    queryKey: ['all-branches'],
    queryFn: async () => {
      const { data, error } = await supabase.from('branches').select('id, branch_name').eq('is_active', true);
      if (error) throw error;
      return data;
    },
    staleTime: 300_000,
  });

  const { data: variants } = useQuery({
    queryKey: ['variants-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('id, sku, products(product_name)')
        .eq('is_active', true);
      if (error) throw error;
      return data;
    },
    staleTime: 300_000,
  });

  return (
    <ModalOverlay onClose={onClose} title="Receive Stock">
      {error && <p className="text-sm text-error mb-3">{error}</p>}
      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Variant ID</label>
          <select className="input" {...register('variantId')}>
            <option value="">Select variant</option>
            {variants?.map((v: any) => (
              <option key={v.id} value={v.id}>{v.sku} - {v.products?.product_name}</option>
            ))}
          </select>
          {errors.variantId && <p className="text-xs text-error mt-1">{errors.variantId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Branch ID</label>
          <select className="input" {...register('branchId')}>
            <option value="">Select branch</option>
            {branches?.map((b: any) => (
              <option key={b.id} value={b.id}>{b.branch_name}</option>
            ))}
          </select>
          {errors.branchId && <p className="text-xs text-error mt-1">{errors.branchId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Quantity</label>
          <input type="number" className="input" {...register('quantity', { valueAsNumber: true })} min={1} />
          {errors.quantity && <p className="text-xs text-error mt-1">{errors.quantity.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Remarks</label>
          <input className="input" {...register('remarks')} placeholder="Optional notes" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Receiving…' : 'Receive Stock'}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

/* ---- Adjust Stock Modal ---- */
function AdjustStockModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<AdjustmentForm>({
    resolver: zodResolver(inventoryAdjustmentSchema),
  });

  const mutation = useMutation({
    mutationFn: (data: AdjustmentForm) => apiClient.post('/inventory/adjustment', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['inventory'] }); onClose(); },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed'),
  });

  const { data: branches } = useQuery({
    queryKey: ['all-branches'],
    queryFn: async () => {
      const { data, error } = await supabase.from('branches').select('id, branch_name').eq('is_active', true);
      if (error) throw error;
      return data;
    },
    staleTime: 300_000,
  });

  const { data: variants } = useQuery({
    queryKey: ['variants-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('id, sku, products(product_name)')
        .eq('is_active', true);
      if (error) throw error;
      return data;
    },
    staleTime: 300_000,
  });

  return (
    <ModalOverlay onClose={onClose} title="Adjust Stock">
      {error && <p className="text-sm text-error mb-3">{error}</p>}
      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Variant ID</label>
          <select className="input" {...register('variantId')}>
            <option value="">Select variant</option>
            {variants?.map((v: any) => (
              <option key={v.id} value={v.id}>{v.sku} - {v.products?.product_name}</option>
            ))}
          </select>
          {errors.variantId && <p className="text-xs text-error mt-1">{errors.variantId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Branch ID</label>
          <select className="input" {...register('branchId')}>
            <option value="">Select branch</option>
            {branches?.map((b: any) => (
              <option key={b.id} value={b.id}>{b.branch_name}</option>
            ))}
          </select>
          {errors.branchId && <p className="text-xs text-error mt-1">{errors.branchId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Quantity</label>
          <input type="number" className="input" {...register('quantity', { valueAsNumber: true })} min={1} />
          {errors.quantity && <p className="text-xs text-error mt-1">{errors.quantity.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Direction</label>
          <select className="input" {...register('direction')}>
            <option value="increase">Increase</option>
            <option value="decrease">Decrease</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Reason *</label>
          <input className="input" {...register('reason')} placeholder="Mandatory reason for adjustment" />
          {errors.reason && <p className="text-xs text-error mt-1">{errors.reason.message}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Adjusting…' : 'Submit Adjustment'}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

/* ---- Transaction History Modal ---- */
function TransactionHistoryModal({ item, onClose }: { item: InventoryRow; onClose: () => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['inventory-transactions', item.id],
    queryFn: () => apiClient.get<{ transactions: InventoryTransaction[] }>(
      `/inventory/${item.id}/transactions`,
    ),
    enabled: !!item.id,
  });

  const transactions = data?.transactions ?? [];

  return (
    <ModalOverlay onClose={onClose} title={`History: ${item.product_name} (${item.sku})`}>
      {isLoading ? (
        <div className="flex justify-center py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : transactions.length === 0 ? (
        <p className="text-sm text-neutral-600 text-center py-8">No transactions recorded.</p>
      ) : (
        <div className="space-y-2 max-h-[400px] overflow-y-auto scrollbar-thin">
          {transactions.map((txn: any) => (
            <div key={txn.id} className="flex items-start justify-between rounded-lg border border-neutral-300/40 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-neutral-900">
                  {(txn.transaction_type || '').replace(/_/g, ' ')}
                </p>
                <p className="text-xs text-neutral-600">
                  by {txn.performedByName} · {new Date(txn.created_at).toLocaleString('en-IN')}
                </p>
                {txn.remarks && <p className="text-xs text-neutral-600 mt-0.5 italic">{txn.remarks}</p>}
              </div>
              <span className={`text-sm font-semibold shrink-0 ml-3 ${
                ['STOCK_RECEIVED', 'ADJUSTMENT_INCREASE', 'TRANSFER_IN'].includes(txn.transaction_type)
                  ? 'text-success'
                  : 'text-error'
              }`}>
                {['STOCK_RECEIVED', 'ADJUSTMENT_INCREASE', 'TRANSFER_IN'].includes(txn.transaction_type) ? '+' : '−'}
                {txn.quantity}
              </span>
            </div>
          ))}
        </div>
      )}
    </ModalOverlay>
  );
}

/* ---- Shared Modal Overlay ---- */
function ModalOverlay({ onClose, title, children }: { onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">{title}</h3>
          <button className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
