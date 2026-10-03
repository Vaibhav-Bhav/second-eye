import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  const queryClient = useQueryClient();
  const [shippingLoading, setShippingLoading] = useState(false);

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

  const status = order.orderStatus || order.order_status;
  const awbCode = order.awbCode || order.awb_code;
  const isShipped = status?.toLowerCase() === 'shipped' || status?.toLowerCase() === 'dispatched';

  const handlePrintLabel = () => {
    const awb = awbCode || 'N/A';
    const orderNum = order.orderNumber || order.order_number || order.id;
    const printWindow = window.open('', '_blank', 'width=600,height=500');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Shipping Label - Order #${orderNum}</title>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; padding: 20px; text-align: center; color: #111; }
              .label-card { border: 2px dashed #3B0B24; border-radius: 12px; padding: 24px; max-width: 450px; margin: 0 auto; text-align: left; }
              .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #3B0B24; padding-bottom: 12px; margin-bottom: 16px; }
              .brand { font-size: 20px; font-weight: bold; color: #3B0B24; }
              .awb-box { background: #FCF9F9; border: 1px solid #F4E8EE; padding: 12px; border-radius: 8px; margin: 16px 0; text-align: center; }
              .awb-code { font-family: monospace; font-size: 22px; font-weight: bold; letter-spacing: 2px; color: #3B0B24; }
              .barcode { font-family: monospace; font-size: 28px; letter-spacing: 4px; margin-top: 8px; text-align: center; }
              .details { font-size: 13px; color: #374151; line-height: 1.6; }
              .footer { margin-top: 20px; font-size: 11px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 12px; }
            </style>
          </head>
          <body>
            <div class="label-card">
              <div class="header">
                <div class="brand">SecondEye Optical</div>
                <div style="font-weight: bold; color: #3B0B24; font-size: 12px;">EXPRESS AIR</div>
              </div>
              <div class="details">
                <div><strong>Order ID:</strong> #${orderNum}</div>
                <div><strong>Carrier:</strong> SecondEye Express / Shiprocket</div>
                <div><strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}</div>
              </div>
              <div class="awb-box">
                <div style="font-size: 11px; color: #6b7280; text-transform: uppercase;">AWB Tracking Number</div>
                <div class="awb-code">${awb}</div>
                <div class="barcode">||| | |||| ||| || ||||</div>
              </div>
              <div class="footer">
                Standard Express Shipping • Fragile Eyewear Handle With Care
              </div>
            </div>
            <script>
              window.onload = function() { window.print(); window.close(); }
            </script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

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
              <span className="badge-neutral mt-0.5">{status}</span>
            </div>
            <div>
              <span className="text-xs text-neutral-600 block">Payment</span>
              <span className="badge-success mt-0.5">{order.paymentStatus || order.payment_status}</span>
            </div>
          </div>
          {awbCode && (
            <div className="bg-rose-50/60 border border-rose-100 rounded-lg p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider font-semibold block">Tracking Number (AWB)</span>
                <span className="font-mono text-sm font-bold text-[#3B0B24]">{awbCode}</span>
              </div>
              <span className="text-xs bg-rose-100 text-[#3B0B24] px-2 py-0.5 rounded font-medium">Shipped</span>
            </div>
          )}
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
        <div className="mt-6 flex flex-wrap justify-between items-center gap-3 border-t border-neutral-300/40 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {status === 'Confirmed' && (
              <button 
                className="btn-primary" 
                onClick={handleCreateShipment}
                disabled={shippingLoading}
              >
                {shippingLoading ? 'Creating...' : 'Create Shipment'}
              </button>
            )}

            {isShipped && (
              <>
                <button 
                  className="btn-primary inline-flex items-center gap-2 !bg-[#3B0B24] hover:!bg-[#2B081A] text-white px-3.5 py-2 rounded-lg font-medium text-xs shadow-sm transition-all" 
                  onClick={handlePrintLabel}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path>
                  </svg>
                  <span>Print Shipping Label</span>
                </button>

                <a
                  href={`https://shiprocket.co/tracking/${awbCode || ''}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#3B0B24] font-semibold bg-rose-50 hover:bg-rose-100 px-3 py-2 rounded-lg border border-rose-200 transition-colors"
                >
                  <span>Track Shipment ({awbCode || 'SE-AWB'})</span>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path>
                  </svg>
                </a>
              </>
            )}
          </div>
          <button className="btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
