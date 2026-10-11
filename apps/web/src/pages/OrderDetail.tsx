import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, MapPin, Package, CreditCard, AlertCircle, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';
import { formatCurrencyINR } from '@secondeye/utils';
import { OrderTrackingTimeline, TrackingEvent } from '../components/OrderTrackingTimeline';

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [isDownloading, setIsDownloading] = useState(false);
  const [trackingEvents, setTrackingEvents] = useState<TrackingEvent[]>([]);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  // Poll/Retry Configuration for Order Details
  const { data: order, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => {
      const res: any = await apiClient.get<any>(`/orders/${id}`);
      return res?.data || res;
    },
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * (attemptIndex + 1), 3000),
    refetchOnMount: 'always',
  });

  useEffect(() => {
    if (!id) return;
    const fetchTrackingDetails = async () => {
      try {
        const trackingData: any = await apiClient.get(`/shipping/track/${id}`);
        if (trackingData?.activities && Array.isArray(trackingData.activities)) {
          setTrackingEvents(trackingData.activities);
        }
      } catch (err) {
        console.warn('Could not fetch real-time tracking events:', err);
      }
    };

    fetchTrackingDetails();
  }, [id]);

  const isCod = Boolean(
    (Array.isArray(order?.payment_transactions) && order.payment_transactions.some((t: any) => t.payment_method?.toUpperCase() === 'COD')) ||
    (order?.payment_transactions && !Array.isArray(order?.payment_transactions) && order?.payment_transactions?.payment_method?.toUpperCase() === 'COD') ||
    order?.payment_method?.toUpperCase() === 'COD'
  );

  const isCodPending = (order?.payment_status === 'Pending' || isCod) && order?.order_status !== 'Delivered' && order?.payment_status !== 'Success' && order?.payment_status !== 'paid';

  const handleDownloadInvoice = async () => {
    try {
      setIsDownloading(true);
      let token = localStorage.getItem('accessToken');
      if (!token) {
        const { data } = await supabase.auth.getSession();
        token = data.session?.access_token || null;
      }

      const identifier = order?.id || order?.order_number || id;
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1'}/orders/${identifier}/invoice`, {
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}) }
      });

      if (!res.ok) throw new Error('Failed to download invoice');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Invoice-${order?.order_number || 'secondeye'}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Failed to download invoice:', err);
      toast.error('Unable to download invoice at this time.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCancelOrder = async () => {
    try {
      setIsCancelling(true);
      await apiClient.post(`/orders/${id}/cancel`);
      toast.success('Order has been cancelled successfully.');
      setIsCancelModalOpen(false);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ['order', id] });
    } catch (err: any) {
      console.error('Cancellation error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to cancel order.');
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-gray-50">
        <div className="w-10 h-10 border-4 border-[#3B0B24]/20 border-t-[#3B0B24] rounded-full animate-spin" />
        <p className="text-sm font-medium text-gray-500">Loading order details...</p>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 lg:px-8 bg-gray-50 min-h-screen text-center">
        <AlertCircle className="h-12 w-12 text-rose-600 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-neutral-900 mb-2">Order Not Found</h1>
        <p className="text-neutral-600 mb-6">
          {error?.message || "We couldn't find the order you're looking for."}
        </p>
        <Link to="/profile?tab=orders" className="btn-primary px-6">Back to Orders</Link>
      </div>
    );
  }

  // Safe accessor for nested address and payment
  const address = order.shipping_address || (Array.isArray(order.addresses) ? order.addresses[0] : order.addresses);
  const payment = Array.isArray(order.payment_transactions) ? order.payment_transactions[0] : order.payment_transactions;

  const orderAgeHours = order?.created_at
    ? (Date.now() - new Date(order.createdAt || order.created_at).getTime()) / (1000 * 60 * 60)
    : 999;
  const canCancel =
    orderAgeHours <= 24 &&
    ['Pending', 'Confirmed', 'Processing'].includes(order?.orderStatus || order?.order_status);
  const isCancelled = (order?.orderStatus || order?.order_status) === 'Cancelled';

  // Dynamic estimated delivery: order.created_at + 4 to 5 calendar days
  const orderCreatedAt = new Date(order?.created_at || order?.createdAt || Date.now());
  const deliveryDateObj = order?.estimated_delivery_date
    ? new Date(order.estimated_delivery_date)
    : new Date(orderCreatedAt.getTime() + 4 * 24 * 60 * 60 * 1000);

  const formattedEstimatedDelivery = deliveryDateObj.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const subtotal = Number(order.subtotal) || 0;
  const grandTotal = Number(order.total_amount ?? order.grand_total) || 0;

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 overflow-x-hidden min-h-screen">
      {/* Header */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-neutral-200">
          <div>
            <Link className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-primary transition-colors mb-2" to="/profile?tab=orders">
              ← Back to Orders
            </Link>
            <h1 className="text-2xl font-bold text-neutral-900 font-display">
              Order #{order.orderNumber || order.order_number}
            </h1>
            <p className="text-xs text-neutral-500 mt-1">
              Placed on {new Date(order.createdAt || order.created_at).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-1 rounded-md text-xs font-semibold tracking-wide uppercase ${
              (order.order_status === 'Cancelled' || order.orderStatus === 'Cancelled') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-neutral-100 text-neutral-800'
            }`}>
              {order.orderStatus || order.order_status}
            </span>

            {/* Invoice / Receipt Button */}
            {order.status !== 'cancelled' && order.status !== 'CANCELLED' && order.order_status?.toLowerCase() !== 'cancelled' && order.orderStatus?.toLowerCase() !== 'cancelled' && (
              <button
                onClick={handleDownloadInvoice}
                disabled={isDownloading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors shadow-sm disabled:opacity-50"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isDownloading ? 'Downloading...' : (isCodPending ? 'Order Receipt' : 'Download Tax Invoice')}</span>
              </button>
            )}

            {/* Cancel Order Button */}
            {canCancel && (
              <button
                onClick={() => setIsCancelModalOpen(true)}
                className="px-3 py-1.5 rounded-lg border border-red-300 text-xs font-medium text-red-600 hover:bg-red-50 hover:border-red-400 transition-colors shadow-sm"
              >
                Cancel Order
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Prominent Cancelled Banner */}
      {isCancelled && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50/70 p-5 text-[#3B0B24] shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center shrink-0 text-rose-700">
              <XCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-gray-900">This Order Has Been Cancelled</h3>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                {isCod
                  ? 'Your COD order was cancelled immediately with zero charges.'
                  : `A full refund of ${formatCurrencyINR(grandTotal)} will be credited back to your original payment source within 5–7 working days.`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-200 text-rose-900 shrink-0">
            Payment: {order.payment_status === 'Refunded' ? 'Refunded' : isCod ? 'Cancelled' : 'Refund Initiated'}
          </span>
        </div>
      )}

      {/* Tracking Timeline */}
      <div className="mb-6">
        <OrderTrackingTimeline 
          orderStatus={order.order_status || order.orderStatus} 
          awbCode={order.awb_code} 
          trackingEvents={trackingEvents} 
          estimatedDelivery={formattedEstimatedDelivery}
        />
      </div>

      {/* Cards Section */}
      <div className="space-y-6">
        {/* Card 1: Items Ordered */}
        <div className="w-full rounded-2xl bg-white border border-neutral-100 p-4 sm:p-6 shadow-sm overflow-hidden">
          <h2 className="text-base sm:text-lg font-bold text-neutral-900 mb-5 flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" /> Items Ordered
          </h2>
          <div className="space-y-5">
            {order.order_items?.map((item: any) => {
              const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
              const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
              const images = variant?.product_images || [];
              const primaryImg = images.find((img: any) => img.is_primary)?.image_url || images[0]?.image_url;

              const imageUrl = item.image_url || primaryImg || '';
              const productName = item.product_name || product?.product_name || product?.name || item.custom_name || 'Eyewear';
              const color = item.color || variant?.color || 'Standard';
              const sku = item.sku || variant?.sku || 'N/A';
              const price = Number(item.price ?? item.unit_price ?? (item.total_price ? item.total_price / (item.quantity || 1) : 0)) || 0;
              const quantity = item.quantity || 1;

              const lensOpt = item.lens_options ? (Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options) : null;
              const lensPkg = item.lens_packages ? (Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages) : null;
              const lensCustomization = item.lens_customization || ((lensOpt || lensPkg) ? {
                power_type: lensOpt?.lens_name,
                lens_name: lensOpt?.lens_name,
                package_name: lensPkg?.name,
                addon_name: item.lens_addon_name || '',
              } : null);

              const rxObj = Array.isArray(item.prescriptions) ? item.prescriptions[0] : (item.prescriptions || item.prescription);
              const rxDetails = rxObj?.details || (typeof item.prescription === 'object' && item.prescription !== null && (item.prescription.odSph !== undefined || item.prescription.osSph !== undefined || item.prescription.od_sph !== undefined) ? item.prescription : null);
              const pType = item.prescription_type || rxObj?.prescription_type || rxObj?.type;
              const pTypeLabel = pType === 'later'
                ? 'Submitted Later'
                : (pType === 'upload' || pType === 'uploaded')
                ? 'Uploaded Document'
                : pType === 'saved'
                ? 'Saved Vault'
                : rxDetails
                ? 'Manual Entry'
                : item.prescription
                ? 'Attached'
                : null;

              return (
                <div key={item.id || item.variant_id} className="border-b border-neutral-100 pb-5 last:border-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3 w-full min-w-0">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {/* Thumbnail */}
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-neutral-50 border border-neutral-100 flex-shrink-0 flex items-center justify-center p-1 overflow-hidden">
                        {imageUrl ? (
                          <img src={imageUrl} alt={productName} className="w-full h-full object-contain" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[10px] text-neutral-400">No img</div>
                        )}
                      </div>
                      {/* Item Details */}
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-neutral-900 truncate">{productName}</h4>
                        <p className="text-xs text-neutral-500 mt-0.5">Color: {color} • SKU: {sku}</p>
                        {lensCustomization && (
                          <div className="mt-2 p-2 bg-[#FBF9F5] rounded-lg text-[11px] text-neutral-600 border border-neutral-200/50 space-y-0.5">
                            <p><span className="font-semibold">Lens:</span> {lensCustomization.power_type || lensCustomization.lens_name}</p>
                            <p><span className="font-semibold">Package:</span> {lensCustomization.package_name}</p>
                            {lensCustomization.addon_name && (
                              <p><span className="font-semibold">Treatment:</span> {lensCustomization.addon_name}</p>
                            )}
                          </div>
                        )}
                        {(pTypeLabel || rxDetails) && (
                          <div className="mt-1.5 p-2 bg-[#FAF6F0] rounded-lg text-[11px] text-neutral-600 border border-amber-900/10 space-y-0.5">
                            {pTypeLabel && <p className="font-semibold text-neutral-800">Power Mode: <span className="font-normal text-neutral-600">{pTypeLabel}</span></p>}
                            {rxDetails && (rxDetails.odSph !== undefined || rxDetails.osSph !== undefined || rxDetails.od_sph !== undefined) && (
                              <div className="mt-1 pt-1 border-t border-amber-900/10 text-[10px] text-amber-900/90 font-mono">
                                <div>OD: SPH {rxDetails.odSph ?? rxDetails.od_sph ?? '0.00'} | CYL {rxDetails.odCyl ?? rxDetails.od_cyl ?? '0.00'} | AXIS {rxDetails.odAxis ?? rxDetails.od_axis ?? '0'}</div>
                                <div>OS: SPH {rxDetails.osSph ?? rxDetails.os_sph ?? '0.00'} | CYL {rxDetails.osCyl ?? rxDetails.os_cyl ?? '0.00'} | AXIS {rxDetails.osAxis ?? rxDetails.os_axis ?? '0'}</div>
                                {rxDetails.pd && <div>PD: {rxDetails.pd} mm</div>}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Price (Never clipped) */}
                    <div className="text-right flex-shrink-0 pl-2">
                      <span className="text-sm font-bold text-neutral-900 block whitespace-nowrap">
                        ₹{Number(price * quantity).toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] text-neutral-400">Qty: {quantity}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Card 2 & 3: Delivery Address & Payment Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Delivery Address */}
          <div className="w-full rounded-2xl bg-white border border-neutral-100 p-4 sm:p-6 shadow-sm overflow-hidden">
            <h2 className="text-base font-bold text-neutral-900 mb-3 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" /> Delivery Address
            </h2>
            {address ? (
              <div className="text-sm text-neutral-700 space-y-1">
                <p className="font-bold text-neutral-900 mb-1">{address.full_name || address.name || 'Customer'}</p>
                <p>{address.address_line1 || address.street}</p>
                {(address.address_line2 || address.landmark) && <p>{address.address_line2 || address.landmark}</p>}
                <p>{address.city}, {address.state} {address.pincode || address.zip_code}</p>
                <p className="pt-2 font-medium">Phone: {address.phone}</p>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">No address details found.</p>
            )}
          </div>

          {/* Payment Info */}
          <div className="w-full rounded-2xl bg-white border border-neutral-100 p-4 sm:p-6 shadow-sm overflow-hidden">
            <h2 className="text-base font-bold text-neutral-900 mb-3 flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" /> Payment Info
            </h2>
            <div className="text-sm text-neutral-700 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Method</span>
                <span className="font-medium">{payment?.payment_method || order.payment_method || (isCod ? 'Cash on Delivery' : 'Online')}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">Status</span>
                <span className={`font-bold ${order.payment_status === 'Success' || order.payment_status === 'paid' ? 'text-emerald-600' : order.payment_status === 'Failed' ? 'text-rose-600' : 'text-amber-600'}`}>
                  {order.payment_status}
                </span>
              </div>
              {(payment?.transaction_id || order.razorpay_payment_id) && (
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500">Transaction ID</span>
                  <span className="font-medium text-xs break-all max-w-[150px] text-right">{payment?.transaction_id || order.razorpay_payment_id}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 4: Order Summary */}
        <div className="w-full rounded-2xl bg-white border border-neutral-100 p-4 sm:p-6 shadow-sm overflow-hidden">
          <h2 className="text-base font-bold text-neutral-900 mb-4">Order Summary</h2>
          <div className="space-y-2 text-xs text-neutral-600">
            <div className="flex justify-between items-center">
              <span>Subtotal</span>
              <span className="font-medium text-neutral-900">₹{Number(order.subtotal || subtotal || 0).toLocaleString('en-IN')}</span>
            </div>
            {Number(order.discount) > 0 && (
              <div className="flex justify-between items-center text-emerald-700">
                <span>Discount</span>
                <span className="font-medium">-₹{Number(order.discount).toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span>GST (5%)</span>
              <span className="font-medium text-neutral-900">₹{Number(order.tax_amount || order.gst || 0).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center text-[10px] text-neutral-400 pl-1">
              <span>CGST (2.5%) + SGST (2.5%)</span>
              <span>₹{(Number(order.tax_amount || order.gst || 0) / 2).toFixed(2)} each</span>
            </div>
            <div className="flex justify-between items-center">
              <span>Delivery</span>
              <span className="text-emerald-700 font-medium">{Number(order.delivery_charge) > 0 ? `₹${Number(order.delivery_charge).toLocaleString('en-IN')}` : 'Free'}</span>
            </div>
            <div className="border-t border-neutral-100 pt-3 flex justify-between items-center text-sm font-bold text-neutral-900">
              <span>Grand Total</span>
              <span className="text-base text-[#3B0B24]">₹{Number(order.total_amount || order.grand_total || 0).toLocaleString('en-IN')}</span>
            </div>
            {isCodPending && (
              <div className="flex justify-between items-center text-xs font-semibold text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-100 mt-2">
                <span>Balance Due on Delivery</span>
                <span>₹{Number(order.total_amount || order.grand_total || 0).toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cancellation Confirmation Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 text-rose-700 mb-4">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6 text-rose-700" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-gray-900">Cancel Order #{order.order_number || order.orderNumber}?</h3>
                <p className="text-xs text-gray-500">This action cannot be undone.</p>
              </div>
            </div>

            <div className="bg-rose-50/50 rounded-xl p-4 border border-rose-100 mb-6 text-sm text-gray-700 space-y-2">
              {isCod ? (
                <p className="font-medium text-gray-800">
                  Your Cash on Delivery order will be cancelled immediately with zero charges.
                </p>
              ) : (
                <div>
                  <p className="font-semibold text-gray-900 mb-1">
                    Full Refund: {formatCurrencyINR(grandTotal)}
                  </p>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    A full refund of {formatCurrencyINR(grandTotal)} will be credited back to your original payment source within 5–7 working days via Razorpay.
                  </p>
                </div>
              )}
              <p className="text-[11px] text-gray-500 pt-1">
                Orders are eligible for self-cancellation within 24 hours of placement before dispatch.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-bold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancelOrder}
                className="flex items-center gap-2 px-5 py-2 rounded-lg bg-rose-700 text-sm font-bold text-white hover:bg-rose-800 transition-colors disabled:opacity-50"
              >
                {isCancelling ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}