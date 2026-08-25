import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { inventoryAdjustmentSchema, stockReceiveSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import type { InventoryTransaction } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';
import type { z } from 'zod';

type AdjustmentForm = z.infer<typeof inventoryAdjustmentSchema>;
type ReceiveForm = z.infer<typeof stockReceiveSchema>;

interface InventoryRow {
  id: string;
  branchId: string;
  branchName: string;
  variantId: string;
  sku: string;
  color: string;
  productName: string;
  modelNumber: string;
  availableQuantity: number;
  reservedQuantity: number;
  sellingPrice: number;
}

export default function Inventory() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ type: 'receive' | 'adjust' | 'history'; item?: InventoryRow } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['inventory', { search, branchFilter, page }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (branchFilter) params.set('branchId', branchFilter);
      params.set('page', String(page));
      params.set('limit', '30');
      return apiClient.get<{ items: InventoryRow[]; total: number }>(
        `/inventory?${params.toString()}`,
      );
    },
  });

  const items: any[] = Array.isArray(data) ? data : (data?.items ?? (data as any)?.data?.items ?? []);
  const total = Array.isArray(data) ? data.length : (data?.total ?? (data as any)?.data?.total ?? 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl font-bold text-neutral-900 font-display">Inventory</h2>
        <div className="flex gap-2">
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
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            className="input"
            placeholder="Search by product name or SKU…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          {user?.role === 'Owner' && (
            <select
              className="input"
              value={branchFilter}
              onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }}
            >
              <option value="">All Branches</option>
              {/* Branches extracted from inventory data for simplicity */}
              {Array.from(new Set(items.map((i) => JSON.stringify({ id: i.branchId || i.branch_id, name: i.branches?.branch_name || i.branchName || i.branch_name }))))
                .map((s) => JSON.parse(s) as { id: string; name: string })
                .map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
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
                {items.map((item) => (
                  <tr key={item.id} className={`hover:bg-neutral-50/50 transition-colors ${(item.availableQuantity ?? item.available_quantity) <= 5 ? 'bg-warning-light/30' : ''}`}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-neutral-900">{item.product_variants?.products?.product_name || item.productName || item.product_name || 'Unknown'}</p>
                      <p className="text-xs text-neutral-600">{item.product_variants?.color || item.color}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-neutral-600">{item.product_variants?.sku || item.sku || 'N/A'}</td>
                    {user?.role === 'Owner' && <td className="px-5 py-3 text-neutral-600">{item.branches?.branch_name || item.branchName || item.branch_name || 'N/A'}</td>}
                    <td className="px-5 py-3 text-center">
                      <span className={`font-semibold ${(item.availableQuantity ?? item.available_quantity) === 0 ? 'text-error' : (item.availableQuantity ?? item.available_quantity) <= 5 ? 'text-warning' : 'text-neutral-900'}`}>
                        {item.availableQuantity ?? item.available_quantity}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-center text-neutral-600">{item.reservedQuantity ?? item.reserved_quantity}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        className="btn-ghost text-xs !px-2 !py-1"
                        onClick={() => setModal({ type: 'history', item })}
                      >
                        History
                      </button>
                    </td>
                  </tr>
                ))}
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

  return (
    <ModalOverlay onClose={onClose} title="Receive Stock">
      {error && <p className="text-sm text-error mb-3">{error}</p>}
      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Variant ID</label>
          <input className="input" {...register('variantId')} placeholder="UUID" />
          {errors.variantId && <p className="text-xs text-error mt-1">{errors.variantId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Branch ID</label>
          <input className="input" {...register('branchId')} placeholder="UUID" />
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

  return (
    <ModalOverlay onClose={onClose} title="Adjust Stock">
      {error && <p className="text-sm text-error mb-3">{error}</p>}
      <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Variant ID</label>
          <input className="input" {...register('variantId')} placeholder="UUID" />
          {errors.variantId && <p className="text-xs text-error mt-1">{errors.variantId.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Branch ID</label>
          <input className="input" {...register('branchId')} placeholder="UUID" />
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
  });

  const transactions = data?.transactions ?? [];

  return (
    <ModalOverlay onClose={onClose} title={`History: ${item.product_variants?.products?.product_name || item.productName} (${item.product_variants?.sku || item.sku})`}>
      {isLoading ? (
        <div className="flex justify-center py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : transactions.length === 0 ? (
        <p className="text-sm text-neutral-600 text-center py-8">No transactions recorded.</p>
      ) : (
        <div className="space-y-2 max-h-[400px] overflow-y-auto scrollbar-thin">
          {transactions.map((txn) => (
            <div key={txn.id} className="flex items-start justify-between rounded-lg border border-neutral-300/40 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-neutral-900">
                  {txn.transactionType.replace(/_/g, ' ')}
                </p>
                <p className="text-xs text-neutral-600">
                  by {txn.performedByName} · {new Date(txn.createdAt).toLocaleString('en-IN')}
                </p>
                {txn.remarks && <p className="text-xs text-neutral-600 mt-0.5 italic">{txn.remarks}</p>}
              </div>
              <span className={`text-sm font-semibold shrink-0 ml-3 ${
                ['STOCK_RECEIVED', 'ADJUSTMENT_INCREASE', 'TRANSFER_IN'].includes(txn.transactionType)
                  ? 'text-success'
                  : 'text-error'
              }`}>
                {['STOCK_RECEIVED', 'ADJUSTMENT_INCREASE', 'TRANSFER_IN'].includes(txn.transactionType) ? '+' : '−'}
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
