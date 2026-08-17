import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { branchSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import type { Branch } from '@secondeye/types';
import type { z } from 'zod';

type BranchFormData = z.infer<typeof branchSchema>;

export default function Settings() {
  const queryClient = useQueryClient();
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<any | null>(null);

  const { data: company, isLoading: loadingCompany } = useQuery({
    queryKey: ['settings', 'company'],
    queryFn: () => apiClient.get<any>('/settings/company'),
  });

  const { data: branches, isLoading: loadingBranches } = useQuery({
    queryKey: ['settings', 'branches'],
    queryFn: () => apiClient.get<any[]>('/settings/branches'),
  });

  const toggleBranchMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.put(`/settings/branches/${id}`, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings', 'branches'] }),
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 font-display">Store & Branch Settings</h2>
        <p className="text-sm text-neutral-600">Manage company details, physical branches, and configurations</p>
      </div>

      {/* Company info card */}
      <div className="card p-5 space-y-4">
        <h3 className="text-base font-semibold text-neutral-900">Company Information</h3>
        {loadingCompany ? (
          <div className="flex justify-center py-4"><div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-neutral-600 block text-xs">Company Name</span>
              <span className="font-medium">{company?.companyName}</span>
            </div>
            <div>
              <span className="text-neutral-600 block text-xs">GSTIN</span>
              <span className="font-mono">{company?.gstin}</span>
            </div>
            <div>
              <span className="text-neutral-600 block text-xs">Email</span>
              <span>{company?.contactEmail}</span>
            </div>
            <div>
              <span className="text-neutral-600 block text-xs">Phone</span>
              <span>{company?.contactPhone}</span>
            </div>
          </div>
        )}
      </div>

      {/* Branches card */}
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-neutral-900">
            Physical Branches ({branches?.length ?? 0})
          </h3>
          <button
            className="btn-primary text-xs"
            onClick={() => {
              setEditingBranch(null);
              setBranchModalOpen(true);
            }}
          >
            + Add Branch
          </button>
        </div>

        {loadingBranches ? (
          <div className="flex justify-center py-6"><div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
        ) : !branches || branches.length === 0 ? (
          <p className="text-sm text-neutral-600 py-4 text-center">No branches configured.</p>
        ) : (
          <div className="divide-y divide-neutral-300/30">
            {branches.map((b: any) => (
              <div key={b.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-neutral-900">{b.branch_name ?? b.branchName}</p>
                    <span className={b.is_active || b.isActive ? 'badge-success' : 'badge-neutral'}>
                      {b.is_active || b.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-0.5">
                    {b.address}, {b.city}, {b.state} - {b.pincode}
                  </p>
                  <p className="text-xs text-neutral-600">
                    Phone: {b.phone ?? 'N/A'} · Email: {b.email ?? 'N/A'}
                  </p>
                </div>
                <button
                  className="btn-ghost text-xs !px-2 !py-1"
                  onClick={() =>
                    toggleBranchMutation.mutate({
                      id: b.id,
                      isActive: !(b.is_active ?? b.isActive),
                    })
                  }
                >
                  {b.is_active || b.isActive ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {branchModalOpen && (
        <BranchModal
          branch={editingBranch}
          onClose={() => {
            setBranchModalOpen(false);
            setEditingBranch(null);
          }}
        />
      )}
    </div>
  );
}

function BranchModal({
  branch,
  onClose,
}: {
  branch: any | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BranchFormData>({
    resolver: zodResolver(branchSchema),
    defaultValues: {
      branchName: branch?.branch_name ?? '',
      address: branch?.address ?? '',
      city: branch?.city ?? '',
      state: branch?.state ?? '',
      pincode: branch?.pincode ?? '',
      phone: branch?.phone ?? '',
      email: branch?.email ?? '',
    },
  });

  const mutation = useMutation({
    mutationFn: (data: BranchFormData) => {
      if (branch) {
        return apiClient.put(`/settings/branches/${branch.id}`, data);
      }
      return apiClient.post('/settings/branches', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'branches'] });
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Operation failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">
            {branch ? 'Edit Branch' : 'Add New Branch'}
          </h3>
          <button className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
        {error && <p className="text-sm text-error mb-3">{error}</p>}
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Branch Name *</label>
            <input className="input" {...register('branchName')} placeholder="e.g. Banjara Hills Store" />
            {errors.branchName && <p className="text-xs text-error mt-1">{errors.branchName.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Street Address *</label>
            <input className="input" {...register('address')} placeholder="e.g. Road No. 12" />
            {errors.address && <p className="text-xs text-error mt-1">{errors.address.message}</p>}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium mb-1">City *</label>
              <input className="input" {...register('city')} placeholder="Hyderabad" />
              {errors.city && <p className="text-xs text-error mt-1">{errors.city.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">State *</label>
              <input className="input" {...register('state')} placeholder="Telangana" />
              {errors.state && <p className="text-xs text-error mt-1">{errors.state.message}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Pincode *</label>
              <input className="input" {...register('pincode')} placeholder="500034" />
              {errors.pincode && <p className="text-xs text-error mt-1">{errors.pincode.message}</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input className="input" {...register('phone')} placeholder="Phone" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input className="input" {...register('email')} placeholder="Email" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : branch ? 'Update' : 'Create Branch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
