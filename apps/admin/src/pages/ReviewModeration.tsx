import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';

export default function ReviewModeration() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: reviews, isLoading } = useQuery({
    queryKey: ['admin', 'reviews'],
    queryFn: () => apiClient.get<any[]>('/admin/reviews'),
  });

  const toggleApprovalMutation = useMutation({
    mutationFn: ({ id, isApproved }: { id: string; isApproved: boolean }) =>
      apiClient.patch(`/admin/reviews/${id}/approve`, { isApproved }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'reviews'] }),
  });

  const isOwner = user?.role === 'Owner';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 font-display">Review Moderation</h2>
        <p className="text-sm text-neutral-600">Review, approve, or hide customer ratings & comments</p>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !reviews || reviews.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-neutral-600">No customer reviews found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Product</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Customer</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Rating</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Comment</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Status</th>
                  {isOwner && <th className="text-right px-5 py-3 font-medium text-neutral-600">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {reviews.map((r: any) => (
                  <tr key={r.id} className="hover:bg-neutral-50/50">
                    <td className="px-5 py-3 font-medium">
                      {r.product_variants?.products?.product_name ?? '—'}
                      <span className="block text-xs text-neutral-600 font-mono">{r.product_variants?.sku}</span>
                    </td>
                    <td className="px-5 py-3 text-xs text-neutral-600">
                      <p className="font-medium text-neutral-900">{r.users?.full_name ?? 'Anonymous'}</p>
                      <p>{r.users?.email}</p>
                    </td>
                    <td className="px-5 py-3 text-center font-bold text-amber-600">
                      {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}
                    </td>
                    <td className="px-5 py-3 max-w-xs text-xs text-neutral-900 truncate">
                      {r.comment || <span className="text-neutral-600 italic">No text</span>}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={r.is_approved ? 'badge-success' : 'badge-warning'}>
                        {r.is_approved ? 'Approved' : 'Hidden / Pending'}
                      </span>
                    </td>
                    {isOwner && (
                      <td className="px-5 py-3 text-right">
                        <button
                          className="btn-ghost text-xs !px-2 !py-1"
                          onClick={() =>
                            toggleApprovalMutation.mutate({
                              id: r.id,
                              isApproved: !r.is_approved,
                            })
                          }
                        >
                          {r.is_approved ? 'Hide' : 'Approve'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
