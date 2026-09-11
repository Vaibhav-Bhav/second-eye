import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import type { Order } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';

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
                      <span className="badge-neutral">{order.orderStatus || order.order_status}</span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={(order.paymentStatus || order.payment_status) === 'Success' ? 'badge-success' : 'badge-warning'}>
                        {order.paymentStatus || order.payment_status}
                      </span>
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
              <span className="badge-neutral mt-0.5">{order.orderStatus || order.order_status}</span>
            </div>
            <div>
              <span className="text-xs text-neutral-600 block">Payment</span>
              <span className="badge-success mt-0.5">{order.paymentStatus || order.payment_status}</span>
            </div>
          </div>
          <div className="border-t border-neutral-300/40 pt-3 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-neutral-600">Subtotal (pre-tax)</span>
              <span>{formatCurrencyINR(Number(order.grandTotal ?? order.grand_total ?? 0) - Number(order.gst ?? 0))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">GST</span>
              <span>{formatCurrencyINR(Number(order.gst ?? 0))}</span>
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
        <div className="mt-6 flex justify-end">
          <button className="btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
