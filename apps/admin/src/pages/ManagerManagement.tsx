import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { managerCreateSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import type { z } from 'zod';

type ManagerCreateFormData = z.infer<typeof managerCreateSchema>;

export default function ManagerManagement() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  const { data: managers, isLoading } = useQuery({
    queryKey: ['admin', 'managers'],
    queryFn: () => apiClient.get<any[]>('/admin/managers'),
  });

  const { data: branches } = useQuery({
    queryKey: ['settings', 'branches'],
    queryFn: () => apiClient.get<any[]>('/settings/branches'),
  });

  const toggleDisableMutation = useMutation({
    mutationFn: (id: string) => apiClient.put(`/admin/managers/${id}/disable`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'managers'] }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 font-display">Branch Managers</h2>
          <p className="text-sm text-neutral-600">Assign store staff and branch access permissions</p>
        </div>
        <button className="btn-primary text-sm" onClick={() => setModalOpen(true)}>
          + Add Manager
        </button>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !managers || managers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-neutral-600">No branch managers created yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Name</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Contact</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Assigned Branch</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Status</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {managers.map((m: any) => (
                  <tr key={m.id} className="hover:bg-neutral-50/50">
                    <td className="px-5 py-3 font-medium text-neutral-900">{m.full_name}</td>
                    <td className="px-5 py-3 text-xs text-neutral-600">
                      <p>{m.email}</p>
                      <p>{m.phone}</p>
                    </td>
                    <td className="px-5 py-3 text-neutral-900 font-medium">
                      {m.branches?.branch_name ?? 'Unassigned'}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={m.is_active ? 'badge-success' : 'badge-neutral'}>
                        {m.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        className="btn-ghost text-xs !px-2 !py-1"
                        onClick={() => toggleDisableMutation.mutate(m.id)}
                      >
                        {m.is_active ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <CreateManagerModal
          branches={branches ?? []}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}

function CreateManagerModal({
  branches,
  onClose,
}: {
  branches: any[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ManagerCreateFormData>({
    resolver: zodResolver(managerCreateSchema),
  });

  const mutation = useMutation({
    mutationFn: (data: ManagerCreateFormData) => apiClient.post('/admin/managers', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'managers'] });
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create manager'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">New Branch Manager</h3>
          <button className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
        {error && <p className="text-sm text-error mb-3">{error}</p>}
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name *</label>
            <input className="input" {...register('fullName')} placeholder="John Doe" />
            {errors.fullName && <p className="text-xs text-error mt-1">{errors.fullName.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email *</label>
            <input className="input" type="email" {...register('email')} placeholder="manager@secondeye.in" />
            {errors.email && <p className="text-xs text-error mt-1">{errors.email.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone *</label>
            <input className="input" {...register('phone')} placeholder="9876543210" />
            {errors.phone && <p className="text-xs text-error mt-1">{errors.phone.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password *</label>
            <input className="input" type="password" {...register('password')} placeholder="••••••••" />
            {errors.password && <p className="text-xs text-error mt-1">{errors.password.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Branch *</label>
            <select className="input" {...register('branchId')}>
              <option value="">Select Branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.branch_name ?? b.branchName}</option>
              ))}
            </select>
            {errors.branchId && <p className="text-xs text-error mt-1">{errors.branchId.message}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Create Manager'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
