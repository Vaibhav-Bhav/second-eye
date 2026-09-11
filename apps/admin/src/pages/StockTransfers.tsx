import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { stockTransferSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { z } from 'zod';

type TransferForm = z.infer<typeof stockTransferSchema>;

interface TransferRow {
  id: string;
  variant_id: string;
  source_branch_id: string;
  destination_branch_id: string;
  quantity: number;
  transfer_status: string;
  initiated_by: string;
  received_by: string | null;
  created_at: string;
  completed_at: string | null;
  product_variants?: { sku: string; color: string; products?: { product_name: string } };
  source?: { branch_name: string };
  destination?: { branch_name: string };
  initiator?: { full_name: string };
  receiver?: { full_name: string } | null;
}

export default function StockTransfers() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['transfers', page],
    queryFn: () =>
      apiClient.get<{ transfers: TransferRow[]; total: number }>(
        `/inventory/transfers?page=${page}&limit=20`,
      ),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/inventory/transfers/${id}/complete`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['transfers'] }),
  });

  const transfers: any[] = Array.isArray(data) ? data : (data?.transfers ?? (data as any)?.data?.transfers ?? []);
  const total = Array.isArray(data) ? data.length : (data?.total ?? (data as any)?.data?.total ?? 0);

  const statusColor: Record<string, string> = {
    Pending: 'badge-warning',
    'In Transit': 'badge bg-blue-50 text-blue-700',
    Completed: 'badge-success',
    Cancelled: 'badge-error',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl font-bold text-neutral-900 font-display">Stock Transfers</h2>
        <button className="btn-primary text-sm" onClick={() => setShowForm(true)}>
          + New Transfer
        </button>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : transfers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <p className="text-sm text-neutral-600">No transfers found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Product</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">From</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">To</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Qty</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Status</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Initiated By</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Date</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {transfers.map((t) => (
                  <tr key={t.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-medium text-neutral-900">
                        {t.product_variants?.products?.product_name ?? '—'}
                      </p>
                      <p className="text-xs text-neutral-600">
                        {t.product_variants?.sku} · {t.product_variants?.color}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-neutral-600">{t.source?.branch_name ?? '—'}</td>
                    <td className="px-5 py-3 text-neutral-600">{t.destination?.branch_name ?? '—'}</td>
                    <td className="px-5 py-3 text-center font-medium">{t.quantity}</td>
                    <td className="px-5 py-3 text-center">
                      <span className={statusColor[t.transfer_status] ?? 'badge-neutral'}>
                        {t.transfer_status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-neutral-600 text-xs">{t.initiator?.full_name ?? '—'}</td>
                    <td className="px-5 py-3 text-neutral-600 text-xs">
                      {new Date(t.created_at).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {(t.transfer_status === 'Pending' || t.transfer_status === 'In Transit') &&
                        (user?.role === 'Owner' || user?.branchId === t.destination_branch_id) && (
                          <button
                            className="px-3 py-1 text-xs font-medium rounded-md border border-success text-success hover:bg-success hover:text-white transition-colors shadow-sm"
                            onClick={() => {
                              if (confirm('Mark this transfer as completed?')) {
                                completeMutation.mutate(t.id);
                              }
                            }}
                          >
                            Complete
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {total > 20 && (
        <div className="flex items-center justify-center gap-2">
          <button className="btn-secondary text-xs" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="text-sm text-neutral-600">Page {page} of {Math.ceil(total / 20)}</span>
          <button className="btn-secondary text-xs" disabled={page >= Math.ceil(total / 20)} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {showForm && <NewTransferModal onClose={() => setShowForm(false)} />}
    </div>
  );
}

function NewTransferModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<TransferForm>({
    resolver: zodResolver(stockTransferSchema),
  });

  const mutation = useMutation({
    mutationFn: (data: TransferForm) => apiClient.post('/inventory/transfers', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['transfers'] }); onClose(); },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed'),
  });

  const { data: branches } = useQuery({
    queryKey: ['branches-list'],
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">New Transfer</h3>
          <button className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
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
            <label className="block text-sm font-medium mb-1">Source Branch ID</label>
            <select className="input" {...register('sourceBranchId')}>
              <option value="">Select source branch</option>
              {branches?.map((b: any) => (
                <option key={b.id} value={b.id}>{b.branch_name}</option>
              ))}
            </select>
            {errors.sourceBranchId && <p className="text-xs text-error mt-1">{errors.sourceBranchId.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Destination Branch ID</label>
            <select className="input" {...register('destinationBranchId')}>
              <option value="">Select destination branch</option>
              {branches?.map((b: any) => (
                <option key={b.id} value={b.id}>{b.branch_name}</option>
              ))}
            </select>
            {errors.destinationBranchId && <p className="text-xs text-error mt-1">{errors.destinationBranchId.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Quantity</label>
            <input type="number" className="input" {...register('quantity', { valueAsNumber: true })} min={1} />
            {errors.quantity && <p className="text-xs text-error mt-1">{errors.quantity.message}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Initiate Transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
