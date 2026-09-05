import { useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { offlineSaleSchema } from '@secondeye/validation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR, calculateGstSplit } from '@secondeye/utils';
import { GST_DEFAULT_RATE_PERCENT } from '@secondeye/config';
import type { z } from 'zod';

type SaleForm = z.infer<typeof offlineSaleSchema>;

interface SaleResult {
  orderId: string;
  orderNumber: string;
  subtotal: number;
  gst: number;
  grandTotal: number;
  invoice: {
    invoiceNumber: string;
    cgst: number;
    sgst: number;
    igst: number;
  };
}

export default function OfflineBilling() {
  const { user } = useAuth();
  const [result, setResult] = useState<SaleResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SaleForm>({
    resolver: zodResolver(offlineSaleSchema),
    defaultValues: {
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      items: [{ variantId: '', quantity: 1 }],
      paymentMethod: 'Cash',
      branchId: user?.branchId ?? '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const mutation = useMutation({
    mutationFn: (data: SaleForm) => apiClient.post<SaleResult>('/billing/offline-sale', data),
    onSuccess: (data) => {
      setResult(data);
      setError(null);
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Sale failed.'),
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

  const onSubmit = (data: SaleForm) => {
    setError(null);
    setResult(null);
    mutation.mutate(data);
  };

  const handleNewSale = () => {
    setResult(null);
    setError(null);
    reset({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      items: [{ variantId: '', quantity: 1 }],
      paymentMethod: 'Cash',
      branchId: user?.branchId ?? '',
    });
  };

  // Show result screen after successful sale
  if (result) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="card p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success-light">
            <span className="text-3xl">✅</span>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 font-display">Sale Completed!</h2>
          <p className="mt-2 text-neutral-600">Order #{result.orderNumber}</p>
        </div>

        <div className="card p-6 space-y-4">
          <h3 className="text-sm font-semibold text-neutral-900">Invoice Summary</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-600">Invoice #</span>
              <span className="font-medium">{result.invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">Subtotal (pre-tax)</span>
              <span>{formatCurrencyINR(result.subtotal)}</span>
            </div>
            {result.invoice.cgst > 0 && (
              <div className="flex justify-between">
                <span className="text-neutral-600">CGST</span>
                <span>{formatCurrencyINR(result.invoice.cgst)}</span>
              </div>
            )}
            {result.invoice.sgst > 0 && (
              <div className="flex justify-between">
                <span className="text-neutral-600">SGST</span>
                <span>{formatCurrencyINR(result.invoice.sgst)}</span>
              </div>
            )}
            {result.invoice.igst > 0 && (
              <div className="flex justify-between">
                <span className="text-neutral-600">IGST</span>
                <span>{formatCurrencyINR(result.invoice.igst)}</span>
              </div>
            )}
            <div className="border-t border-neutral-300/40 pt-2 flex justify-between font-semibold text-base">
              <span>Grand Total</span>
              <span className="text-primary">{formatCurrencyINR(result.grandTotal)}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button className="btn-primary flex-1" onClick={handleNewSale}>
            New Sale
          </button>
          <button className="btn-secondary flex-1" onClick={() => window.print()}>
            Print Invoice
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h2 className="text-xl font-bold text-neutral-900 font-display">New Walk-in Sale</h2>

      {error && (
        <div className="rounded-lg bg-error-light border border-error/20 px-4 py-3">
          <p className="text-sm text-error">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Customer Info */}
        <div className="card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-neutral-900">Customer Information</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium mb-1.5">Customer Name *</label>
              <input className={`input ${errors.customerName ? 'border-error' : ''}`} {...register('customerName')} placeholder="Walk-in customer name" />
              {errors.customerName && <p className="text-xs text-error mt-1">{errors.customerName.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Phone *</label>
              <input className={`input ${errors.customerPhone ? 'border-error' : ''}`} {...register('customerPhone')} placeholder="10-digit mobile" />
              {errors.customerPhone && <p className="text-xs text-error mt-1">{errors.customerPhone.message}</p>}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">Email (optional)</label>
            <input className="input" {...register('customerEmail')} placeholder="customer@email.com" />
          </div>
        </div>

        {/* Items */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900">
              Items <span className="text-neutral-600 font-normal">({fields.length})</span>
            </h3>
            <button type="button" className="btn-secondary text-xs" onClick={() => append({ variantId: '', quantity: 1 })}>
              + Add Item
            </button>
          </div>

          <div className="rounded-lg bg-warning-light/50 border border-warning/20 px-4 py-2.5">
            <p className="text-xs text-warning font-medium">
              💡 Prices are GST-inclusive.
            </p>
          </div>

          <div className="space-y-3">
            {fields.map((field, index) => (
              <div key={field.id} className="flex items-end gap-3 rounded-lg border border-neutral-300/50 p-3">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Variant *</label>
                  <select
                    className={`input text-sm ${errors.items?.[index]?.variantId ? 'border-error' : ''}`}
                    {...register(`items.${index}.variantId`)}
                  >
                    <option value="">Select variant</option>
                    {variants?.map((v: any) => (
                      <option key={v.id} value={v.id}>{v.sku} - {v.products?.product_name}</option>
                    ))}
                  </select>
                </div>
                <div className="w-24">
                  <label className="block text-xs font-medium text-neutral-600 mb-1">Qty *</label>
                  <input
                    type="number"
                    className="input text-sm"
                    {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                    min={1}
                  />
                </div>
                {fields.length > 1 && (
                  <button
                    type="button"
                    className="btn-ghost !p-2 text-error"
                    onClick={() => remove(index)}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Payment */}
        <div className="card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-neutral-900">Payment</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium mb-1.5">Payment Method *</label>
              <select className="input" {...register('paymentMethod')}>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Branch *</label>
              <select
                className={`input ${errors.branchId ? 'border-error' : ''}`}
                {...register('branchId')}
                disabled={user?.role === 'Branch Manager'}
              >
                <option value="">Select branch</option>
                {branches?.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.branch_name}</option>
                ))}
              </select>
              {errors.branchId && <p className="text-xs text-error mt-1">{errors.branchId.message}</p>}
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={isSubmitting || mutation.isPending}>
            {isSubmitting || mutation.isPending ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Processing…
              </span>
            ) : 'Complete Sale'}
          </button>
        </div>
      </form>
    </div>
  );
}
