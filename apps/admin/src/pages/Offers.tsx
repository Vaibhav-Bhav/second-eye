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
  offer_products?: { variant_id: string }[];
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
          <h2 className="text-xl font-bold text-neutral-900 font-display">Offers & Promotions</h2>
          <p className="text-sm text-neutral-600">Create and manage marketing offers</p>
        </div>
        {isOwner && (
          <button
            className="btn-primary text-sm"
            onClick={() => {
              setEditingOffer(null);
              setModalOpen(true);
            }}
          >
            + Create Offer
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !offers || offers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-neutral-600">No offers found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Offer Name</th>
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
                  const isActive = offer.isActive ?? offer.is_active;

                  return (
                    <tr key={offer.id} className="hover:bg-neutral-50/50 transition-colors">
                      <td className="px-5 py-3 font-medium text-neutral-900">{offer.offerName || offer.offer_name}</td>
                      <td className="px-5 py-3 text-neutral-900 font-semibold">
                        {offerType === 'Percentage'
                          ? `${discountValue}% OFF`
                          : `₹${discountValue} OFF`}
                      </td>
                      <td className="px-5 py-3 text-xs text-neutral-600">
                        {new Date(startDate).toLocaleDateString('en-IN')} -{' '}
                        {new Date(endDate).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-5 py-3 text-center">
                        {isExpired ? (
                          <span className="badge-error">Expired</span>
                        ) : isActive ? (
                          <span className="badge-success">Active</span>
                        ) : (
                          <span className="badge-neutral">Disabled</span>
                        )}
                      </td>
                      {isOwner && (
                        <td className="px-5 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              className="btn-ghost text-xs !px-2 !py-1"
                              onClick={() => {
                                toggleActiveMutation.mutate({
                                  id: offer.id,
                                  isActive: !isActive,
                                });
                              }}
                            >
                              {isActive ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              className="btn-ghost text-xs !px-2 !py-1 text-error hover:text-error"
                              onClick={() => {
                                if (confirm(`Delete offer "${offer.offerName || offer.offer_name}"?`)) {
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
    formState: { errors, isSubmitting },
  } = useForm<OfferFormData>({
    resolver: zodResolver(offerSchema),
    defaultValues: {
      offerName: (offer as any)?.offerName ?? (offer as any)?.offer_name ?? '',
      offerType: (offer as any)?.offerType ?? (offer as any)?.offer_type ?? 'Percentage',
      discountValue: (offer as any)?.discountValue ?? (offer as any)?.discount_value ?? 10,
      startDate: ((offer as any)?.startDate || (offer as any)?.start_date) ? ((offer as any)?.startDate || (offer as any)?.start_date).split('T')[0] : new Date().toISOString().split('T')[0],
      endDate: ((offer as any)?.endDate || (offer as any)?.end_date) ? ((offer as any)?.endDate || (offer as any)?.end_date).split('T')[0] : new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    },
  });

  const mutation = useMutation({
    mutationFn: (data: OfferFormData) => {
      if (offer) {
        return apiClient.put(`/offers/${(offer as any).id}`, data);
      }
      return apiClient.post('/offers', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers'] });
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Operation failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">
            {offer ? 'Edit Offer' : 'Create Offer'}
          </h3>
          <button className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
        {error && <p className="text-sm text-error mb-3">{error}</p>}
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Offer Name *</label>
            <input className="input" {...register('offerName')} placeholder="e.g. Summer Sale 2026" />
            {errors.offerName && <p className="text-xs text-error mt-1">{errors.offerName.message}</p>}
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
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : offer ? 'Update Offer' : 'Create Offer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
