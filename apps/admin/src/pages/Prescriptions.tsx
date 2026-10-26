import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { formatCurrencyINR } from '@secondeye/utils';

type FilterTab = 'All' | 'Pending Review' | 'Pending Submission' | 'Verified';
type OrderStatusFilter = 'Active Orders' | 'Completed' | 'Cancelled' | 'All';

interface PrescriptionOrder {
  id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  created_at: string;
  prescription_status: string;
  users?: {
    id: string;
    full_name?: string;
    phone?: string;
    email?: string;
  };
  addresses?: {
    full_name?: string;
    phone?: string;
    city?: string;
    state?: string;
  };
  prescription_items?: any[];
  order_items?: any[];
}

export default function Prescriptions() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<FilterTab>('All');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatusFilter>('Active Orders');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<PrescriptionOrder | null>(null);

  const { data: orders = [], isLoading, error } = useQuery<PrescriptionOrder[]>({
    queryKey: ['admin-prescriptions', activeTab],
    queryFn: () => apiClient.get<PrescriptionOrder[]>(`/admin/prescriptions${activeTab !== 'All' ? `?status=${encodeURIComponent(activeTab)}` : ''}`),
  });

  const verifyMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: string }) =>
      apiClient.patch(`/admin/prescriptions/${orderId}/verify`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-prescriptions'] });
      if (selectedOrder) {
        setSelectedOrder((prev) => (prev ? { ...prev, prescription_status: 'Verified' } : null));
      }
    },
  });

  // Calculate fulfillment filter counts
  const orderStatusCounts = {
    'Active Orders': orders.filter((o) => {
      const s = (o.order_status || '').toLowerCase();
      return s !== 'delivered' && s !== 'completed' && s !== 'cancelled' && s !== 'canceled';
    }).length,
    Completed: orders.filter((o) => {
      const s = (o.order_status || '').toLowerCase();
      return s === 'delivered' || s === 'completed';
    }).length,
    Cancelled: orders.filter((o) => {
      const s = (o.order_status || '').toLowerCase();
      return s === 'cancelled' || s === 'canceled';
    }).length,
    All: orders.length,
  };

  const filteredOrders = orders.filter((o) => {
    // 1. Order Fulfillment Filter
    const st = (o.order_status || '').toLowerCase();
    const isCompleted = st === 'delivered' || st === 'completed';
    const isCancelled = st === 'cancelled' || st === 'canceled';

    if (orderStatusFilter === 'Active Orders') {
      if (isCompleted || isCancelled) return false;
    } else if (orderStatusFilter === 'Completed') {
      if (!isCompleted) return false;
    } else if (orderStatusFilter === 'Cancelled') {
      if (!isCancelled) return false;
    }

    // 2. Search query filter
    if (!search.trim()) return true;
    const query = search.toLowerCase();
    const orderNum = (o.order_number || o.id).toLowerCase();
    const customer = (o.users?.full_name || o.addresses?.full_name || '').toLowerCase();
    const phone = (o.users?.phone || o.addresses?.phone || '').toLowerCase();
    return orderNum.includes(query) || customer.includes(query) || phone.includes(query);
  });

  // Calculate tab counts
  const counts = {
    All: orders.length,
    'Pending Review': orders.filter((o) => o.prescription_status === 'Pending Review').length,
    'Pending Submission': orders.filter((o) => o.prescription_status === 'Pending Submission').length,
    Verified: orders.filter((o) => o.prescription_status === 'Verified').length,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900 font-display">Lab & Prescriptions</h2>
          <p className="text-sm text-neutral-600">
            Review customer optical powers, verify uploaded files, and manage lab queue
          </p>
        </div>
      </div>

      {/* Top Filter Bar: Order Fulfillment Status + Verification Status + Search */}
      <div className="card p-4 space-y-3">
        {/* Row 1: Order Fulfillment State Filter (Active Orders default) & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider mr-1">
              Order Status:
            </span>
            {(['Active Orders', 'Completed', 'Cancelled', 'All'] as OrderStatusFilter[]).map((filter) => {
              const count = orderStatusCounts[filter];
              const isActive = orderStatusFilter === filter;
              return (
                <button
                  key={filter}
                  onClick={() => setOrderStatusFilter(filter)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-neutral-900 text-white shadow-sm'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isActive ? 'bg-white/20 text-white' : 'bg-neutral-200 text-neutral-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[260px]">
            <input
              type="text"
              placeholder="Search order #, customer, phone..."
              className="input w-full text-xs pl-8 py-2"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <svg
              className="w-4 h-4 text-neutral-400 absolute left-2.5 top-2.5 pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        {/* Row 2: Verification Status Sub-tabs (Pending Review, Pending Submission, Verified, All) */}
        <div className="pt-2 border-t border-neutral-100 flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider mr-1">
            Verification:
          </span>
          {(['All', 'Pending Review', 'Pending Submission', 'Verified'] as FilterTab[]).map((tab) => {
            const count = counts[tab];
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#3B0B24] text-white shadow-sm'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                }`}
              >
                <span>{tab}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-neutral-200 text-neutral-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : error ? (
          <div className="p-8 text-center text-error text-sm">Failed to load prescriptions.</div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <svg className="w-12 h-12 text-neutral-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-sm font-medium text-neutral-700">No prescriptions found.</p>
            <p className="text-xs text-neutral-500 mt-1">There are no orders matching the selected filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-semibold text-neutral-600 text-xs">Order #</th>
                  <th className="text-left px-5 py-3 font-semibold text-neutral-600 text-xs">Customer Name & Phone</th>
                  <th className="text-left px-5 py-3 font-semibold text-neutral-600 text-xs">Frame & Lens Package</th>
                  <th className="text-center px-5 py-3 font-semibold text-neutral-600 text-xs">Prescription Type</th>
                  <th className="text-center px-5 py-3 font-semibold text-neutral-600 text-xs">Verification Status</th>
                  <th className="text-center px-5 py-3 font-semibold text-neutral-600 text-xs">Order Status</th>
                  <th className="text-right px-5 py-3 font-semibold text-neutral-600 text-xs">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {filteredOrders.map((order) => {
                  const items = order.prescription_items || order.order_items || [];
                  const firstItem = items[0] || {};
                  const productName = firstItem.productName || firstItem.product_variants?.products?.name || firstItem.product_variants?.products?.product_name || 'Eyewear Frame';
                  const lensPackage = firstItem.lensPackage || firstItem.lens_packages?.name || firstItem.lens_options?.name || firstItem.lens_options?.lens_name || 'Frame Only';

                  // Determine prescription type label across items
                  const pTypes = items.map((it: any) => {
                    const p = it.prescription || it.prescriptions;
                    const pt = it.prescription_type || p?.prescription_type || p?.type;
                    if (pt === 'manual' || p?.details?.odSph !== undefined || p?.odSph !== undefined || p?.od_sph !== undefined) return 'Manual Entry';
                    if (pt === 'upload' || p?.image_url || p?.imageUrl) return 'Uploaded File';
                    if (pt === 'saved') return 'Saved Vault';
                    if (pt === 'later' || it.prescription_status === 'Pending Submission') return 'Submit Later';
                    return 'Zero Power';
                  });
                  const pType = Array.from(new Set(pTypes)).join(', ') || 'Submit Later';

                  const customerName = order.users?.full_name || order.addresses?.full_name || 'Customer';
                  const customerPhone = order.users?.phone || order.addresses?.phone || 'N/A';

                  return (
                    <tr key={order.id} className="hover:bg-neutral-50/50 transition-colors">
                      <td className="px-5 py-3.5 font-mono font-medium text-neutral-900 text-xs">
                        #{order.order_number || order.id.slice(-6)}
                        <span className="block text-[10px] text-neutral-400 font-sans mt-0.5">
                          {new Date(order.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-neutral-900 text-xs">{customerName}</div>
                        <div className="text-[11px] text-neutral-500 font-mono mt-0.5">{customerPhone}</div>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="text-xs font-medium text-neutral-900">{productName}</div>
                        <div className="text-[11px] text-neutral-500 mt-0.5 flex items-center gap-1.5">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#3B0B24]" />
                          {lensPackage}
                          {(firstItem.lens_packages?.price || firstItem.lens_customization?.package_price) && (
                            <span className="font-semibold text-neutral-700">
                              (₹{Number(firstItem.lens_packages?.price || firstItem.lens_customization?.package_price).toLocaleString('en-IN')})
                            </span>
                          )}
                          {items.length > 1 && <span className="text-[10px] text-neutral-400">(+{items.length - 1} more)</span>}
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-neutral-100 text-neutral-700">
                          {pType}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-center">
                        <StatusBadge status={order.prescription_status} />
                      </td>

                      <td className="px-5 py-3.5 text-center">
                        <OrderStatusBadge status={order.order_status} />
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => setSelectedOrder(order)}
                          className="btn-primary !px-3 !py-1 text-xs inline-flex items-center gap-1.5 !bg-[#3B0B24] hover:!bg-[#2B081A]"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          <span>Review</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {selectedOrder && (
        <ReviewModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onVerify={(orderId) => verifyMutation.mutate({ orderId, status: 'Verified' })}
          isVerifying={verifyMutation.isPending}
        />
      )}
    </div>
  );
}

function OrderStatusBadge({ status }: { status?: string }) {
  const norm = (status || 'Confirmed').toLowerCase();

  // Delivered / Completed (Green badge)
  if (norm === 'delivered' || norm === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        {status === 'Delivered' ? 'Delivered' : 'Completed'}
      </span>
    );
  }

  // In Production / Processing (Purple badge)
  if (norm.includes('production') || norm.includes('processing')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
        <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse" />
        {status || 'In Production'}
      </span>
    );
  }

  // Cancelled (Red/Grey badge)
  if (norm === 'cancelled' || norm === 'canceled') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
        Cancelled
      </span>
    );
  }

  // Confirmed / Pending / Ready for Dispatch (Blue badge)
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
      <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
      {status || 'Confirmed'}
    </span>
  );
}

function StatusBadge({ status }: { status?: string }) {
  switch (status) {
    case 'Verified':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
          <svg className="w-3 h-3 text-emerald-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
          Verified
        </span>
      );
    case 'Pending Submission':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          Pending Submission
        </span>
      );
    case 'Pending Review':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-[#3B0B24] border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-[#3B0B24]" />
          Pending Review
        </span>
      );
  }
}

function ReviewModal({
  order,
  onClose,
  onVerify,
  isVerifying,
}: {
  order: PrescriptionOrder;
  onClose: () => void;
  onVerify: (orderId: string) => void;
  isVerifying: boolean;
}) {
  const customerName = order.users?.full_name || order.addresses?.full_name || 'Customer';
  const customerPhone = order.users?.phone || order.addresses?.phone || '';
  const items = order.order_items?.length ? order.order_items : (order.prescription_items || []);

  // WhatsApp clarification message
  const waPhone = customerPhone.replace(/\D/g, '');
  const formattedWa = waPhone.length === 10 ? `91${waPhone}` : waPhone;
  const waMessage = encodeURIComponent(
    `Hello ${customerName}, this is SecondEye Optical Lab regarding your order #${order.order_number || order.id.slice(-6)}. We are reviewing your prescription and need a quick clarification to ensure optimal lens fitting:`
  );
  const waLink = `https://wa.me/${formattedWa}?text=${waMessage}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50 rounded-t-2xl sticky top-0 z-10 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-neutral-900 font-display">
                Prescription Review: #{order.order_number || order.id.slice(-6)}
              </h3>
              <StatusBadge status={order.prescription_status} />
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Customer: <span className="font-semibold text-neutral-800">{customerName}</span> · Phone:{' '}
              <span className="font-mono text-neutral-800">{customerPhone || 'N/A'}</span> · Total Items: <span className="font-bold text-neutral-900">{items.length}</span>
            </p>
          </div>
          <button className="btn-ghost !p-1 text-neutral-400 hover:text-neutral-700 text-lg" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Modal Body: Map through ALL order items */}
        <div className="p-6 space-y-6">
          {items.map((item: any, idx: number) => {
            const productName = item.productName || item.product_variants?.products?.name || item.product_variants?.products?.product_name || 'Eyewear Frame';
            const lensPackage = item.lensPackage || item.lens_packages?.name || item.lens_options?.name || item.lens_options?.lens_name || 'Frame Only';
            const rx = item.prescription || item.prescriptions || item.lens_customization?.prescription || item.lens_customization?.prescription_data || item.prescription_data || {};
            const rxData = rx.prescription_data || rx.details || item.lens_customization?.prescription_data || item.lens_customization?.prescription || (typeof rx === 'object' && rx !== null ? rx : {});

            // Extract OD / OS values for this specific item
            const odSph = rxData.odSph ?? rxData.od_sph ?? rx.odSph ?? rx.od_sph ?? '0.00';
            const odCyl = rxData.odCyl ?? rxData.od_cyl ?? rx.odCyl ?? rx.od_cyl ?? '0.00';
            const odAxis = rxData.odAxis ?? rxData.od_axis ?? rx.odAxis ?? rx.od_axis ?? '-';
            const odAdd = rxData.odAdd ?? rxData.od_add ?? rx.odAdd ?? rx.od_add ?? '-';

            const osSph = rxData.osSph ?? rxData.os_sph ?? rx.osSph ?? rx.os_sph ?? '0.00';
            const osCyl = rxData.osCyl ?? rxData.os_cyl ?? rx.osCyl ?? rx.os_cyl ?? '0.00';
            const osAxis = rxData.osAxis ?? rxData.os_axis ?? rx.osAxis ?? rx.os_axis ?? '-';
            const osAdd = rxData.osAdd ?? rxData.os_add ?? rx.osAdd ?? rx.os_add ?? '-';

            const rawPd = rxData.pd ?? rx.pd;
            const pd = rawPd && String(rawPd).trim() !== '' && String(rawPd) !== '0' && String(rawPd) !== '-' ? String(rawPd) : null;
            const fileUrl = rx.imageUrl || rx.image_url || rx.fileUrl || rx.file_url || item.prescription_file_url || rxData.imageUrl || rxData.image_url || rxData.fileUrl || rxData.file_url;
            const pType = item.prescription_type || rx.prescription_type || rx.type || rxData.prescription_type;
            const isSubmitLater = pType === 'later' || item.prescription_status === 'Pending Submission';
            const isNotApplicable = item.prescription_status === 'Not Applicable' && !item.lens_packages && !item.lens_options && !item.prescription_id && !rx.id;

            return (
              <div key={item.id || idx} className="border border-neutral-200 rounded-xl p-5 bg-neutral-50/40 space-y-4 shadow-sm">
                {/* Item Header */}
                <div className="bg-rose-50/80 border border-rose-100 rounded-lg p-3.5 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#3B0B24] text-white">
                        Item #{idx + 1}
                      </span>
                      <span className="text-sm font-bold text-[#3B0B24]">{productName}</span>
                    </div>
                    <p className="text-xs text-neutral-600 mt-1">
                      Lens Package: <span className="font-semibold text-neutral-900">{lensPackage}</span>
                      {(item.lens_packages?.price || item.lens_customization?.package_price) && (
                        <span className="ml-1 text-neutral-700 font-semibold">
                          (₹{Number(item.lens_packages?.price || item.lens_customization?.package_price).toLocaleString('en-IN')})
                        </span>
                      )}
                      {item.prescription_status && (
                        <span className="ml-2 font-mono text-[10px] text-neutral-500">
                          (Status: {item.prescription_status})
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-neutral-500 block">Item Total</span>
                    <span className="text-sm font-bold text-neutral-900 font-mono">
                      {formatCurrencyINR(Number(item.total_price || item.unit_price || 0))}
                    </span>
                  </div>
                </div>

                {/* Case 1: Submit Power Later */}
                {isSubmitLater && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                      <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      Submit Power Later
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      Customer opted to submit power later for this item. Please contact the customer to obtain power details.
                    </p>
                  </div>
                )}

                {/* Case 2: Optical Power Table (Shown for both manual input & uploaded documents decoded by AI) */}
                {!isSubmitLater && !isNotApplicable && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-700">
                          {fileUrl ? 'Digitized Optical Power Table (OD / OS)' : 'Optical Power Chart (OD / OS)'}
                        </h4>
                        {fileUrl && (
                          <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                            AI / Lab Verified
                          </span>
                        )}
                      </div>
                      {pd && (
                        <span className="text-xs font-semibold text-[#3B0B24] bg-rose-50 px-2 py-0.5 rounded border border-rose-100">
                          PD: {pd} mm
                        </span>
                      )}
                    </div>

                    <div className="border border-neutral-200 rounded-xl overflow-hidden shadow-sm bg-white">
                      <table className="w-full text-xs text-center">
                        <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-700">
                          <tr>
                            <th className="py-2 px-3 text-left font-semibold">Eye</th>
                            <th className="py-2 px-3 font-semibold">SPH</th>
                            <th className="py-2 px-3 font-semibold">CYL</th>
                            <th className="py-2 px-3 font-semibold">AXIS</th>
                            <th className="py-2 px-3 font-semibold">ADD</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 font-mono text-neutral-900">
                          <tr className="hover:bg-neutral-50/50">
                            <td className="py-2 px-3 text-left font-sans font-bold text-[#3B0B24]">Right (OD)</td>
                            <td className="py-2 px-3 font-semibold">{odSph}</td>
                            <td className="py-2 px-3">{odCyl}</td>
                            <td className="py-2 px-3">{odAxis}</td>
                            <td className="py-2 px-3">{odAdd}</td>
                          </tr>
                          <tr className="hover:bg-neutral-50/50">
                            <td className="py-2 px-3 text-left font-sans font-bold text-[#3B0B24]">Left (OS)</td>
                            <td className="py-2 px-3 font-semibold">{osSph}</td>
                            <td className="py-2 px-3">{osCyl}</td>
                            <td className="py-2 px-3">{osAxis}</td>
                            <td className="py-2 px-3">{osAdd}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Case 3: File Upload Preview (Displayed directly below the digitized power table) */}
                {fileUrl && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-700">Uploaded Prescription Document</h4>
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#3B0B24] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <span>Open Full Size</span>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                      </a>
                    </div>

                    <div className="border border-neutral-200 rounded-xl overflow-hidden bg-white p-2 flex items-center justify-center min-h-[180px]">
                      {typeof fileUrl === 'string' && fileUrl.toLowerCase().endsWith('.pdf') ? (
                        <iframe src={fileUrl} className="w-full h-72 rounded-lg border border-neutral-200" title="Prescription PDF" />
                      ) : (
                        <img src={fileUrl} alt="Customer Prescription" className="max-h-72 object-contain rounded-lg shadow-sm" />
                      )}
                    </div>
                  </div>
                )}

                {/* Case 4: Not Applicable */}
                {isNotApplicable && (
                  <div className="p-3 bg-neutral-100/70 border border-neutral-200 rounded-lg text-xs text-neutral-600 font-medium">
                    Zero Power / Frame Only — No optical prescription required for this item.
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Modal Footer / Actions */}
        <div className="p-6 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3 bg-neutral-50/50 rounded-b-2xl sticky bottom-0 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            {order.prescription_status !== 'Verified' && (
              <button
                onClick={() => onVerify(order.id)}
                disabled={isVerifying}
                className="btn-primary !bg-emerald-700 hover:!bg-emerald-800 text-white text-xs px-4 py-2 inline-flex items-center gap-1.5 shadow-sm font-semibold"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
                <span>{isVerifying ? 'Verifying...' : 'Mark All Items Verified'}</span>
              </button>
            )}

            {customerPhone && (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-[#25D366] hover:bg-[#20ba59] text-white shadow-sm transition-all"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.275.072.376-.044c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.099.824z" />
                </svg>
                <span>Request Clarification</span>
              </a>
            )}
          </div>

          <button className="btn-secondary text-xs px-4 py-2" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
