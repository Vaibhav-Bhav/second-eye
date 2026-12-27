import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { offerSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import type { Offer } from '@secondeye/types';
import type { z } from 'zod';

type OfferFormData = z.infer<typeof offerSchema>;

interface OfferWithProducts extends Offer {
  coupon_code?: string | null;
  couponCode?: string | null;
  offer_products?: { variant_id: string }[];
}

const PERCENT_PRESETS = [10, 20, 30] as const;

function generateRandomCouponCode(prefix = 'SE', pct?: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return pct ? `${prefix}${pct}-${suffix}` : `${prefix}-${suffix}`;
}

export default function Offers() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<OfferWithProducts | null>(null);

  const { data: offersData, isLoading } = useQuery({
    queryKey: ['offers'],
    queryFn: () => apiClient.get<OfferWithProducts[]>('/offers'),
  });

  const offers: any[] = Array.isArray(offersData) ? offersData : ((offersData as any)?.data ?? []);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/offers/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offers'] }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.put(`/offers/${id}`, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offers'] }),
  });

  const isOwner = user?.role === 'Owner';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 font-display">Promo Codes & Offers</h2>
          <p className="text-sm text-neutral-600">
            Manage percentage and flat promo codes (e.g. SE10, SE20, SE30) used at checkout
          </p>
        </div>
        {isOwner && (
          <button
            className="btn-primary text-sm"
            onClick={() => {
              setEditingOffer(null);
              setModalOpen(true);
            }}
          >
            + Create Promo Code
          </button>
        )}
      </div>

      {/* Quick status summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {PERCENT_PRESETS.map((pct) => {
          const match = offers.find(
            (o) =>
              (o.coupon_code || o.couponCode || '').toUpperCase() === `SE${pct}`
          );
          if (!match) return null;
          const active = Boolean(match.isActive ?? match.is_active);
          return (
            <div
              key={pct}
              className="card p-4 flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-mono text-sm font-bold text-[#3B0B24]">
                  {match.coupon_code || match.couponCode}
                </p>
                <p className="text-xs text-neutral-600">{pct}% Off Checkout Promo</p>
              </div>
              {isOwner ? (
                <button
                  type="button"
                  disabled={toggleActiveMutation.isPending}
                  onClick={() =>
                    toggleActiveMutation.mutate({ id: match.id, isActive: !active })
                  }
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    active
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                  }`}
                >
                  {active ? 'Active' : 'Inactive'}
                </button>
              ) : (
                <span className={active ? 'badge-success' : 'badge-neutral'}>
                  {active ? 'Active' : 'Inactive'}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !offers || offers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-neutral-600">No promo codes found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Offer Name</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Promo Code</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Discount</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Validity</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Status</th>
                  {isOwner && <th className="text-right px-5 py-3 font-medium text-neutral-600">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {offers.map((offer) => {
                  const endDate = offer.endDate || offer.end_date;
                  const startDate = offer.startDate || offer.start_date;
                  const isExpired = new Date(endDate) < new Date();
                  const offerType = offer.offerType || offer.offer_type;
                  const discountValue = offer.discountValue ?? offer.discount_value;
                  const isActive = Boolean(offer.isActive ?? offer.is_active);
                  const couponCode = offer.couponCode || offer.coupon_code;

                  return (
                    <tr key={offer.id} className="hover:bg-neutral-50/50 transition-colors">
                      <td className="px-5 py-3 font-medium text-neutral-900">
                        {offer.offerName || offer.offer_name}
                      </td>
                      <td className="px-5 py-3">
                        {couponCode ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 font-mono text-xs font-bold text-[#3B0B24] tracking-wider">
                            {couponCode}
                          </span>
                        ) : (
                          <span className="text-xs text-neutral-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-neutral-900 font-semibold">
                        {offerType === 'Percentage'
                          ? `${Number(discountValue)}% OFF`
                          : `₹${Number(discountValue).toLocaleString('en-IN')} OFF`}
                      </td>
                      <td className="px-5 py-3 text-xs text-neutral-600">
                        {new Date(startDate).toLocaleDateString('en-IN')} –{' '}
                        {new Date(endDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-5 py-3 text-center">
                        {isExpired ? (
                          <span className="badge-error">Expired</span>
                        ) : isOwner ? (
                          <button
                            type="button"
                            disabled={toggleActiveMutation.isPending}
                            onClick={() =>
                              toggleActiveMutation.mutate({
                                id: offer.id,
                                isActive: !isActive,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                            }`}
                            title="Click to toggle active status"
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isActive ? 'bg-emerald-600' : 'bg-neutral-500'
                              }`}
                            />
                            {isActive ? 'Active' : 'Inactive'}
                          </button>
                        ) : isActive ? (
                          <span className="badge-success">Active</span>
                        ) : (
                          <span className="badge-neutral">Inactive</span>
                        )}
                      </td>
                      {isOwner && (
                        <td className="px-5 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              className="btn-ghost text-xs !px-2 !py-1"
                              onClick={() => {
                                setEditingOffer(offer);
                                setModalOpen(true);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-ghost text-xs !px-2 !py-1 text-error hover:text-error"
                              onClick={() => {
                                if (confirm(`Delete promo "${couponCode || offer.offerName || offer.offer_name}"?`)) {
                                  deleteMutation.mutate(offer.id);
                                }
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <OfferModal
          offer={editingOffer}
          onClose={() => {
            setModalOpen(false);
            setEditingOffer(null);
          }}
        />
      )}
    </div>
  );
}

function OfferModal({
  offer,
  onClose,
}: {
  offer: OfferWithProducts | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OfferFormData>({
    resolver: zodResolver(offerSchema),
    defaultValues: {
      offerName: (offer as any)?.offerName ?? (offer as any)?.offer_name ?? '',
      couponCode: (offer as any)?.couponCode ?? (offer as any)?.coupon_code ?? '',
      offerType: (offer as any)?.offerType ?? (offer as any)?.offer_type ?? 'Percentage',
      discountValue: Number((offer as any)?.discountValue ?? (offer as any)?.discount_value ?? 10),
      isActive: Boolean((offer as any)?.isActive ?? (offer as any)?.is_active ?? true),
      startDate: ((offer as any)?.startDate || (offer as any)?.start_date)
        ? String((offer as any)?.startDate || (offer as any)?.start_date).split('T')[0]
        : new Date().toISOString().split('T')[0],
      endDate: ((offer as any)?.endDate || (offer as any)?.end_date)
        ? String((offer as any)?.endDate || (offer as any)?.end_date).split('T')[0]
        : new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
    },
  });

  const watchedType = watch('offerType');
  const watchedValue = watch('discountValue');
  const watchedCode = watch('couponCode');

  const mutation = useMutation({
    mutationFn: (data: OfferFormData) => {
      const payload = {
        ...data,
        couponCode: data.couponCode ? data.couponCode.trim().toUpperCase() : null,
      };
      if (offer) {
        return apiClient.put(`/offers/${(offer as any).id}`, payload);
      }
      return apiClient.post('/offers', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers'] });
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Operation failed'),
  });

  const applyPercentPreset = (pct: number) => {
    setValue('offerType', 'Percentage', { shouldValidate: true });
    setValue('discountValue', pct, { shouldValidate: true });
    if (!offer) {
      setValue('offerName', `SecondEye ${pct}% Off`, { shouldValidate: true });
      if (!watchedCode) {
        setValue('couponCode', generateRandomCouponCode('SE', pct), { shouldValidate: true });
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">
            {offer ? 'Edit Promo Code' : 'Create Promo Code'}
          </h3>
          <button type="button" className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
        {error && <p className="text-sm text-error mb-3">{error}</p>}
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
          {/* Quick-select discount presets */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
              Quick Discount Presets
            </label>
            <div className="flex flex-wrap gap-2">
              {PERCENT_PRESETS.map((pct) => {
                const isSelected = watchedType === 'Percentage' && Number(watchedValue) === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyPercentPreset(pct)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                      isSelected
                        ? 'bg-[#3B0B24] text-white border-[#3B0B24]'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:border-[#3B0B24] hover:text-[#3B0B24]'
                    }`}
                  >
                    {pct}% OFF
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Offer Name *</label>
            <input className="input" {...register('offerName')} placeholder="e.g. SecondEye 10% Off" />
            {errors.offerName && <p className="text-xs text-error mt-1">{errors.offerName.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Promo Code *</label>
            <div className="flex gap-2">
              <input
                className="input uppercase font-mono tracking-wider"
                {...register('couponCode')}
                placeholder="e.g. SE10"
              />
              <button
                type="button"
                onClick={() => {
                  const pct = watchedType === 'Percentage' ? Number(watchedValue) || undefined : undefined;
                  setValue('couponCode', generateRandomCouponCode('SE', pct), { shouldValidate: true });
                }}
                className="btn-secondary text-xs whitespace-nowrap"
              >
                Generate Code
              </button>
            </div>
            {errors.couponCode && <p className="text-xs text-error mt-1">{errors.couponCode.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Type *</label>
              <select className="input" {...register('offerType')}>
                <option value="Percentage">Percentage (%)</option>
                <option value="Flat">Flat Amount (₹)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Discount Value *</label>
              <input
                type="number"
                step="0.01"
                className="input"
                {...register('discountValue', { valueAsNumber: true })}
              />
              {errors.discountValue && <p className="text-xs text-error mt-1">{errors.discountValue.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Start Date *</label>
              <input type="date" className="input" {...register('startDate')} />
              {errors.startDate && <p className="text-xs text-error mt-1">{errors.startDate.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">End Date *</label>
              <input type="date" className="input" {...register('endDate')} />
              {errors.endDate && <p className="text-xs text-error mt-1">{errors.endDate.message}</p>}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-neutral-700 cursor-pointer">
            <input type="checkbox" className="rounded border-neutral-300" {...register('isActive')} />
            Active (customers can apply this promo code immediately)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isSubmitting || mutation.isPending}>
              {isSubmitting || mutation.isPending ? 'Saving…' : offer ? 'Update Promo' : 'Create Promo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
