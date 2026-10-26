import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import type { Order } from '@secondeye/types';
import { formatCurrencyINR, getOrderTaxDetails } from '@secondeye/utils';

export default function Orders() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-orders', { statusFilter, page }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      params.set('page', String(page));
      params.set('limit', '20');
      return apiClient.get<{ orders?: Order[]; total?: number } | Order[]>(`/orders?${params.toString()}`);
    },
  });

  const orders: any[] = Array.isArray(data) ? data : (data?.orders ?? (data as any)?.data?.orders ?? (data as any)?.data ?? []);
  const total = Array.isArray(data) ? data.length : (data?.total ?? (data as any)?.data?.total ?? orders.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 font-display">Orders</h2>
          <p className="text-sm text-neutral-600">View customer & walk-in orders</p>
        </div>
      </div>

      {/* Filter */}
      <div className="card p-4">
        <div className="flex items-center gap-3">
          <select
            className="input max-w-xs"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Order Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Processing">Processing</option>
            <option value="Ready for Dispatch">Ready for Dispatch</option>
            <option value="Shipped">Shipped</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-neutral-600">No orders found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Order #</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Date</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Status</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Payment</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Grand Total</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-neutral-50/50 transition-colors">
                    <td className="px-5 py-3 font-medium text-neutral-900 font-mono">
                      {order.orderNumber || order.order_number || order.id}
                    </td>
                    <td className="px-5 py-3 text-neutral-600 text-xs">
                      {new Date(order.createdAt || order.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3 text-center">
                      {(() => {
                        const s = order.orderStatus || order.order_status;
                        return (
                          <span className={s === 'Cancelled' ? 'bg-red-100 text-red-700 border border-red-200 text-xs px-2.5 py-0.5 rounded-full font-semibold' : 'badge-neutral'}>
                            {s}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-5 py-3 text-center">
                      {(() => {
                        const p = order.paymentStatus || order.payment_status;
                        return (
                          <span className={
                            p === 'Success' ? 'badge-success' :
                            p === 'Refunded' ? 'bg-purple-100 text-purple-700 border border-purple-200 text-xs px-2 py-0.5 rounded-full font-medium' :
                            p === 'Cancelled' ? 'bg-red-100 text-red-700 border border-red-200 text-xs px-2 py-0.5 rounded-full font-medium' :
                            'badge-warning'
                          }>
                            {p}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-neutral-900">
                      {formatCurrencyINR(Number(order.grandTotal ?? order.grand_total ?? order.totalAmount ?? order.total_amount ?? 0))}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        className="btn-ghost text-xs !px-2 !py-1"
                        onClick={() => setSelectedOrder(order)}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedOrder && (
        <OrderDetailModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />
      )}
    </div>
  );
}

function OrderDetailModal({ order, onClose }: { order: any; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [shippingLoading, setShippingLoading] = useState(false);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);

  const handleCreateShipment = async () => {
    try {
      setShippingLoading(true);
      await apiClient.post('/shipping/mock/create', { order_id: order.id });
      await queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      onClose();
    } catch (err) {
      console.error('Failed to create shipment:', err);
      alert('Failed to create shipment. Check console for details.');
    } finally {
      setShippingLoading(false);
    }
  };

  const handlePrintInvoice = async () => {
    try {
      setInvoiceLoading(true);
      const res = await apiClient.get<any>(`/orders/${order.id}/invoice?format=html`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const printWindow = window.open(url, '_blank');
      if (printWindow) {
        printWindow.onload = () => {
          printWindow.print();
        };
        setTimeout(() => {
          try {
            printWindow.print();
          } catch (_) {}
        }, 600);
      }
    } catch (err) {
      console.error('Failed to load invoice:', err);
      alert('Could not open tax invoice');
    } finally {
      setInvoiceLoading(false);
    }
  };

  const handleAdminCancel = async () => {
    const orderNum = order.orderNumber || order.order_number || order.id;
    const confirmed = window.confirm(
      `Are you sure you want to cancel Order #${orderNum} on behalf of the customer? This will cancel any Shiprocket courier dispatch, restock inventory, and process a Razorpay refund if prepaid.`
    );
    if (!confirmed) return;

    try {
      setCancelLoading(true);
      await apiClient.post(`/orders/${order.id}/cancel`);
      alert(`Order #${orderNum} has been cancelled successfully.`);
      await queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      onClose();
    } catch (err: any) {
      console.error('Failed to cancel order:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to cancel order.');
    } finally {
      setCancelLoading(false);
    }
  };

  const status = order.orderStatus || order.order_status;
  const paymentStatus = order.paymentStatus || order.payment_status;
  const awbCode = order.awbCode || order.awb_code;
  const isShipped = status?.toLowerCase() === 'shipped' || status?.toLowerCase() === 'dispatched';
  const isCancelled = status?.toLowerCase() === 'cancelled' || order.status?.toLowerCase() === 'cancelled';
  const canAdminCancel = !['shipped', 'delivered', 'cancelled'].includes(status?.toLowerCase());

  // Check refund transaction details if present
  const refundTxn = Array.isArray(order.payment_transactions)
    ? order.payment_transactions.find((t: any) => t.payment_method?.toLowerCase().includes('refund'))
    : null;

  // Determine dynamic tax labels (5%, 18%, or Mixed)
  const taxDetails = getOrderTaxDetails(order);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 font-display">
            Order #{order.orderNumber || order.order_number || order.id}
          </h3>
          <button className="btn-ghost !p-1" onClick={onClose}>✕</button>
        </div>
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-xs text-neutral-600 block">Status</span>
              <span className={isCancelled ? 'bg-red-100 text-red-700 border border-red-200 text-xs px-2.5 py-0.5 rounded-full font-semibold mt-0.5 inline-block' : 'badge-neutral mt-0.5'}>
                {status}
              </span>
            </div>
            <div>
              <span className="text-xs text-neutral-600 block">Payment</span>
              <span className={
                paymentStatus === 'Success' ? 'badge-success mt-0.5' :
                paymentStatus === 'Refunded' ? 'bg-purple-100 text-purple-700 border border-purple-200 text-xs px-2 py-0.5 rounded-full font-medium mt-0.5 inline-block' :
                paymentStatus === 'Cancelled' ? 'bg-red-100 text-red-700 border border-red-200 text-xs px-2 py-0.5 rounded-full font-medium mt-0.5 inline-block' :
                'badge-warning mt-0.5'
              }>
                {paymentStatus}
              </span>
            </div>
          </div>

          {/* Cancellation Notice Banner */}
          {isCancelled && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-red-800">Order Cancelled</span>
                <span className="text-[10px] bg-red-200 text-red-900 px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                  Cancelled
                </span>
              </div>
              <p className="text-xs text-red-700">
                Order Cancelled by Customer within 24h Window.
              </p>
              {(refundTxn?.transaction_id || paymentStatus === 'Refunded') && (
                <div className="pt-1 text-xs text-red-800">
                  <span className="font-semibold">Razorpay Refund ID: </span>
                  <span className="font-mono text-[11px] font-bold">
                    {refundTxn?.transaction_id || order.razorpay_payment_id || 'Processed'}
                  </span>
                  <span className="ml-2 text-[10px] bg-purple-100 text-purple-800 border border-purple-200 px-1.5 py-0.5 rounded font-semibold">
                    Refunded
                  </span>
                </div>
              )}
            </div>
          )}

          {awbCode ? (
            <div className="bg-rose-50/60 border border-rose-100 rounded-lg p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider font-semibold block">Tracking Number (AWB)</span>
                <span className="font-mono text-sm font-bold text-[#3B0B24]">{awbCode}</span>
              </div>
              <span className="text-xs bg-rose-100 text-[#3B0B24] px-2 py-0.5 rounded font-medium">Shipped</span>
            </div>
          ) : isShipped ? (
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-amber-700 uppercase tracking-wider font-semibold block">Courier Status</span>
                <span className="text-xs font-semibold text-amber-900">Shipment Registered — Awaiting Courier Assignment</span>
              </div>
              <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-medium">Manifested</span>
            </div>
          ) : null}

          {/* Item Summary Breakdown */}
          {Array.isArray(order.order_items || order.items) && (order.order_items || order.items).length > 0 && (
            <div className="border-t border-neutral-300/40 pt-3 space-y-2">
              <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider block">
                Item Breakdown ({(order.order_items || order.items).length})
              </span>
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {(order.order_items || order.items).map((item: any, i: number) => {
                  const pName = item.product_variants?.products?.product_name || item.product_variants?.products?.name || item.custom_name || item.custom_item_name || 'Eyewear Frame';
                  const pkgName = item.lens_packages?.name || item.lens_customization?.package_name;
                  const pkgPrice = item.lens_packages?.price ?? item.lens_customization?.package_price;
                  return (
                    <div key={item.id || i} className="bg-neutral-50 rounded-lg p-2.5 border border-neutral-200/70 text-xs flex justify-between items-start gap-2">
                      <div className="space-y-0.5">
                        <span className="font-semibold text-neutral-900 block">{pName}</span>
                        {pkgName && (
                          <div className="text-[11px] text-neutral-600 flex items-center gap-1">
                            <span className="text-[#3B0B24] font-medium">Lens: {pkgName}</span>
                            {pkgPrice !== undefined && (
                              <span className="font-semibold text-neutral-700">
                                (₹{Number(pkgPrice).toLocaleString('en-IN')})
                              </span>
                            )}
                          </div>
                        )}
                        <span className="text-[10px] text-neutral-400">Qty: {item.quantity || 1}</span>
                      </div>
                      <span className="font-mono font-bold text-neutral-900">
                        {formatCurrencyINR(Number(item.total_price || item.unit_price || 0))}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="border-t border-neutral-300/40 pt-3 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-neutral-600">Subtotal (pre-tax)</span>
              <span>{formatCurrencyINR(Number(order.grandTotal ?? order.grand_total ?? 0) - Number(order.gst ?? 0))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">{taxDetails.gstLabel}</span>
              <span>{formatCurrencyINR(Number(order.gst ?? 0))}</span>
            </div>
            <div className="flex justify-between text-xs text-neutral-400 pl-2">
              <span>{taxDetails.splitLabel}</span>
              <span>{formatCurrencyINR(Number(order.gst ?? 0) / 2)} each</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">Delivery</span>
              <span>{formatCurrencyINR(Number(order.deliveryCharge ?? order.delivery_charge ?? 0))}</span>
            </div>
            <div className="flex justify-between font-bold text-primary pt-1 border-t border-neutral-300/40">
              <span>Grand Total</span>
              <span>{formatCurrencyINR(Number(order.grandTotal ?? order.grand_total ?? order.totalAmount ?? order.total_amount ?? 0))}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-between items-center gap-3 border-t border-neutral-300/40 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {!isCancelled && status === 'Confirmed' && (
              <button 
                className="btn-primary" 
                onClick={handleCreateShipment}
                disabled={shippingLoading}
              >
                {shippingLoading ? 'Creating...' : 'Create Shipment'}
              </button>
            )}

            {/* Print Tax Invoice for any confirmed / active order */}
            {!isCancelled && (
              <button 
                className="btn-secondary inline-flex items-center gap-1.5 !px-3 !py-2 text-xs font-semibold text-neutral-800 border border-neutral-300 hover:bg-neutral-50 rounded-lg shadow-sm transition-all" 
                onClick={handlePrintInvoice}
                disabled={invoiceLoading}
                title="Print official GST Tax Invoice for mailer document pouch"
              >
                <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                </svg>
                <span>{invoiceLoading ? 'Loading Invoice...' : 'Print Tax Invoice'}</span>
              </button>
            )}

            {/* Staff / Admin Cancel Order Override Button */}
            {canAdminCancel && (
              <button
                className="inline-flex items-center gap-1.5 !px-3 !py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg shadow-sm transition-all disabled:opacity-50"
                onClick={handleAdminCancel}
                disabled={cancelLoading}
                title="Cancel order on behalf of customer and auto-refund/restock"
              >
                <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
                <span>{cancelLoading ? 'Cancelling...' : 'Cancel Order'}</span>
              </button>
            )}

            {awbCode && !isCancelled ? (
              <a
                href={`https://shiprocket.co/tracking/${awbCode}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-[#3B0B24] font-semibold bg-rose-50 hover:bg-rose-100 px-3 py-2 rounded-lg border border-rose-200 transition-colors"
              >
                <span>Track Shipment ({awbCode})</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path>
                </svg>
              </a>
            ) : isShipped && !isCancelled ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500 bg-neutral-100 px-3 py-2 rounded-lg border border-neutral-200">
                Awaiting Courier AWB
              </span>
            ) : null}
          </div>
          <button className="btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

