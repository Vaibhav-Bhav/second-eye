import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Download, MapPin, Package, CreditCard, AlertCircle, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';
import { formatCurrencyINR } from '@secondeye/utils';
import { OrderTrackingTimeline, TrackingEvent } from '../components/OrderTrackingTimeline';

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<any>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [trackingEvents, setTrackingEvents] = useState<TrackingEvent[]>([]);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const fetchOrderDetails = async () => {
    if (!id) return;
    try {
      const { data, error: supabaseError } = await supabase
        .from('orders')
        .select(`
          id, order_number, subtotal, discount, gst, delivery_charge, grand_total, order_status, payment_status, created_at, awb_code,
          addresses (*),
          payment_transactions (*),
          order_items (
            id, quantity, unit_price, total_price, prescription, prescription_id, prescription_status,
            product_variants (
              id, color, sku,
              products ( product_name ),
              product_images ( image_url, is_primary )
            ),
            lens_options ( lens_name ),
            lens_packages ( name, price ),
            prescriptions:prescription_id ( id, prescription_type, details, image_url )
          )
        `)
        .eq('id', id)
        .single();

      if (supabaseError) throw supabaseError;
      if (data) setOrder(data);
    } catch (err) {
      console.error('Error refreshing order details:', err);
    }
  };

  useEffect(() => {
    let isMounted = true;
    if (!id) return;

    const fetchOrderDetails = async () => {
      setLoading(true);
      setError(null);
      
      let attempts = 0;
      const maxAttempts = 8;
      
      while (attempts < maxAttempts) {
        try {
          const { data, error: supabaseError } = await supabase
            .from('orders')
            .select(`
              id, order_number, subtotal, discount, gst, delivery_charge, grand_total, order_status, payment_status, created_at, awb_code,
              addresses (*),
              payment_transactions (*),
              order_items (
                id, quantity, unit_price, total_price, prescription, prescription_id, prescription_status,
                product_variants (
                  id, color, sku,
                  products ( product_name ),
                  product_images ( image_url, is_primary )
                ),
                lens_options ( lens_name ),
                lens_packages ( name, price ),
                prescriptions:prescription_id ( id, prescription_type, details, image_url )
              )
            `)
            .eq('id', id)
            .single();

          if (supabaseError) throw supabaseError;

          if (
            data &&
            data.order_items &&
            data.order_items.length > 0 &&
            data.addresses &&
            ((Array.isArray(data.addresses) && data.addresses.length > 0) || typeof data.addresses === 'object')
          ) {
            if (isMounted) {
              setOrder(data);
              setLoading(false);
            }
            return;
          }
        } catch (err) {
          console.log(`Fetch attempt ${attempts + 1} for order ${id}...`, err);
        }

        attempts++;
        if (attempts < maxAttempts) {
          await new Promise((res) => setTimeout(res, 1000));
        }
      }

      if (isMounted) {
        const { data: basicOrder, error: basicErr } = await supabase
          .from('orders')
          .select(`
            id, order_number, subtotal, discount, gst, delivery_charge, grand_total, order_status, payment_status, created_at, awb_code,
            addresses (*),
            payment_transactions (*),
            order_items (
              id, quantity, unit_price, total_price, prescription, prescription_id, prescription_status,
              product_variants (
                id, color, sku,
                products ( product_name ),
                product_images ( image_url, is_primary )
              ),
              lens_options ( lens_name ),
              lens_packages ( name, price ),
              prescriptions:prescription_id ( id, prescription_type, details, image_url )
            )
          `)
          .eq('id', id)
          .single();

        if (basicOrder && !basicErr) {
          setOrder(basicOrder);
        } else {
          setError(basicErr || new Error('Order not found'));
        }
        setLoading(false);
      }
    };

    fetchOrderDetails();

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

    return () => {
      isMounted = false;
    };
  }, [id]);

  const isCod = Boolean(
    (Array.isArray(order?.payment_transactions) && order.payment_transactions.some((t: any) => t.payment_method?.toUpperCase() === 'COD')) ||
    (order?.payment_transactions && !Array.isArray(order?.payment_transactions) && order?.payment_transactions?.payment_method?.toUpperCase() === 'COD') ||
    order?.payment_method?.toUpperCase() === 'COD'
  );

  const isCodPending = (order?.payment_status === 'Pending' || isCod) && order?.order_status !== 'Delivered' && order?.payment_status !== 'Success';
  const invoiceButtonLabel = isCodPending ? 'Order Receipt' : 'Download Tax Invoice';

  const handleDownloadInvoice = async () => {
    try {
      setIsDownloading(true);
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1'}/orders/${id}/invoice`, {
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}) }
      });
      
      if (!res.ok) throw new Error('Failed to download invoice');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${isCodPending ? 'Receipt' : 'Tax-Invoice'}-${order?.order_number || id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      toast.error('Failed to download invoice.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (loading || (!order && !error)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-gray-50">
        <div className="w-10 h-10 border-4 border-[#3B0B24]/20 border-t-[#3B0B24] rounded-full animate-spin" />
        <p className="text-sm font-medium text-gray-500">Loading order details...</p>
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 lg:px-8 bg-gray-50 min-h-screen text-center">
        <AlertCircle className="h-12 w-12 text-error mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-neutral-900 mb-2">Order Not Found</h1>
        <p className="text-neutral-600 mb-6">We couldn't find the order you're looking for.</p>
        <Link to="/orders" className="btn-primary px-6">Back to Orders</Link>
      </div>
    );
  }

  // Safe accessor for nested address
  const address = Array.isArray(order.addresses) ? order.addresses[0] : order.addresses;
  const payment = Array.isArray(order.payment_transactions) ? order.payment_transactions[0] : order.payment_transactions;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Pending': return 'bg-warning/10 text-warning';
      case 'Confirmed': return 'bg-primary/10 text-primary';
      case 'Processing': return 'bg-secondary/10 text-secondary-dark';
      case 'Ready for Dispatch': return 'bg-info/10 text-info';
      case 'Shipped': return 'bg-info/10 text-info';
      case 'Dispatched': return 'bg-info/10 text-info';
      case 'Out for Delivery': return 'bg-info/10 text-info';
      case 'Delivered': return 'bg-success/10 text-success';
      case 'Cancelled': return 'bg-error/10 text-error';
      default: return 'bg-neutral-100 text-neutral-600';
    }
  };

  const subtotal = Number(order.subtotal) || 0;
  const gstAmount = Number(order.gst) || (subtotal > 0 ? subtotal - (subtotal / 1.18) : 0);
  const baseTotal = subtotal > 0 ? subtotal - gstAmount : 0;

  const orderAgeHours = order?.created_at
    ? (Date.now() - new Date(order.createdAt || order.created_at).getTime()) / (1000 * 60 * 60)
    : 999;
  const canCancel =
    orderAgeHours <= 24 &&
    ['Pending', 'Confirmed', 'Processing'].includes(order?.orderStatus || order?.order_status);
  const isCancelled = (order?.orderStatus || order?.order_status) === 'Cancelled';

  const handleCancelOrder = async () => {
    try {
      setIsCancelling(true);
      await apiClient.post(`/orders/${id}/cancel`);
      toast.success('Order has been cancelled successfully.');
      setIsCancelModalOpen(false);
      await fetchOrderDetails();
    } catch (err: any) {
      console.error('Cancellation error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to cancel order.');
    } finally {
      setIsCancelling(false);
    }
  };

  const hoursRemaining = Math.max(0, Math.floor(24 - orderAgeHours));

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 lg:px-8 bg-gray-50 min-h-screen">
      <div className="mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-neutral-200">
          {/* Left: Order Info */}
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

          {/* Right: Status Badge & Actions */}
          <div className="flex flex-col items-start md:items-end gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={`px-2.5 py-1 rounded-md text-xs font-semibold tracking-wide uppercase ${
                (order.order_status === 'Cancelled' || order.orderStatus === 'Cancelled') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-neutral-100 text-neutral-800'
              }`}>
                {order.orderStatus || order.order_status}
              </span>

              {/* Invoice / Receipt Button */}
              <button
                onClick={handleDownloadInvoice}
                disabled={isDownloading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors shadow-sm disabled:opacity-50"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
                  </svg>
                )}
                <span>{isDownloading ? 'Downloading...' : (isCodPending ? 'Order Receipt' : 'Download Tax Invoice')}</span>
              </button>

              {/* Cancel Order Button (if eligible) */}
              {canCancel && (
                <button
                  onClick={() => setIsCancelModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-red-300 text-xs font-medium text-red-600 hover:bg-red-50 hover:border-red-400 transition-colors shadow-sm"
                >
                  Cancel Order
                </button>
              )}
            </div>

            {/* Subtle Eligibility Helper text placed neatly underneath */}
            {canCancel && (
              <span className="text-[11px] text-neutral-400 font-medium">
                Eligible for instant cancellation for next {hoursRemaining}h
              </span>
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
                  : `A full refund of ${formatCurrencyINR(Number(order.grand_total) || 0)} will be credited back to your original payment source within 5–7 working days.`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-200 text-rose-900 shrink-0">
            Payment: {order.payment_status === 'Refunded' ? 'Refunded' : isCod ? 'Cancelled' : 'Refund Initiated'}
          </span>
        </div>
      )}

      <div className="mb-8">
        <OrderTrackingTimeline 
          orderStatus={order.order_status} 
          awbCode={order.awb_code} 
          trackingEvents={trackingEvents} 
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Items & Summary */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-neutral-900 mb-6 flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" /> Items Ordered
            </h2>
            <div className="space-y-6">
              {order.order_items?.map((item: any) => {
                const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
                const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
                const images = variant?.product_images || [];
                const primaryImg = images.find((img: any) => img.is_primary)?.image_url || images[0]?.image_url;
                
                const lensOpt = item.lens_options ? (Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options) : null;
                const lensPkg = item.lens_packages ? (Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages) : null;

                return (
                  <div key={item.id} className="flex gap-4 border-b border-gray-200 pb-6 last:border-0 last:pb-0">
                    <div className="h-24 w-24 shrink-0 rounded-xl bg-gray-50 border border-gray-200 p-2">
                      {primaryImg ? (
                        <img src={primaryImg} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-neutral-400">No img</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-primary text-lg truncate">{product?.product_name || 'Product'}</p>
                      <p className="text-sm text-neutral-600 mt-0.5">Color: {variant?.color} • SKU: {variant?.sku}</p>
                      
                      {/* Lens & Prescription Power Details Box */}
                      {(() => {
                        const rxObj = Array.isArray(item.prescriptions) ? item.prescriptions[0] : (item.prescriptions || item.prescription);
                        const rxDetails = rxObj?.details || (typeof item.prescription === 'object' && item.prescription !== null && (item.prescription.odSph !== undefined || item.prescription.osSph !== undefined || item.prescription.od_sph !== undefined) ? item.prescription : null);

                        const pType = item.prescription_type || rxObj?.prescription_type || rxObj?.type;
                        const pTypeLabel = pType === 'later'
                          ? 'Submitted Later'
                          : pType === 'upload'
                          ? 'Uploaded Document'
                          : pType === 'saved'
                          ? 'Saved Vault'
                          : rxDetails
                          ? 'Manual Entry'
                          : item.prescription
                          ? 'Attached'
                          : null;

                        if (!lensOpt && !lensPkg && !pTypeLabel && !rxDetails) return null;

                        return (
                          <div className="mt-2 flex flex-col gap-1.5 rounded-md bg-[#FAF6F0] px-3.5 py-2.5 text-xs border border-amber-900/10 w-full sm:w-auto">
                            {lensOpt && <p className="font-semibold text-neutral-800">Lens: <span className="font-normal text-neutral-600">{lensOpt.lens_name}</span></p>}
                            {lensPkg && <p className="font-semibold text-neutral-800">Package: <span className="font-normal text-neutral-600">{lensPkg.name}</span></p>}
                            {pTypeLabel && <p className="font-semibold text-neutral-800">Power Mode: <span className="font-normal text-neutral-600">{pTypeLabel}</span></p>}
                            
                            {rxDetails && (rxDetails.odSph !== undefined || rxDetails.osSph !== undefined || rxDetails.od_sph !== undefined) && (
                              <div className="mt-1.5 pt-2 border-t border-amber-900/10 text-xs text-amber-900/90">
                                <p className="font-bold text-[11px] text-[#3B0B24] mb-1">Power Details:</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[11px]">
                                  <div><span className="font-sans font-medium text-neutral-600">OD (Right):</span> SPH {rxDetails.odSph ?? rxDetails.od_sph ?? '0.00'} | CYL {rxDetails.odCyl ?? rxDetails.od_cyl ?? '0.00'} | AXIS {rxDetails.odAxis ?? rxDetails.od_axis ?? '0'}</div>
                                  <div><span className="font-sans font-medium text-neutral-600">OS (Left):</span> SPH {rxDetails.osSph ?? rxDetails.os_sph ?? '0.00'} | CYL {rxDetails.osCyl ?? rxDetails.os_cyl ?? '0.00'} | AXIS {rxDetails.osAxis ?? rxDetails.os_axis ?? '0'}</div>
                                </div>
                                {rxDetails.pd && (
                                  <div className="mt-0.5 font-mono text-[11px]">
                                    <span className="font-sans font-medium text-neutral-600">PD:</span> {rxDetails.pd} mm
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-neutral-900">{formatCurrencyINR(Number(item.unit_price) || 0)}</p>
                      <p className="text-xs text-neutral-500 mt-1">Qty: {item.quantity}</p>
                      <p className="text-sm font-bold text-primary mt-2">{formatCurrencyINR(Number(item.total_price) || 0)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Address & Payment */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-neutral-900 mb-4 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" /> Delivery Address
            </h2>
            {address ? (
              <div className="text-sm text-neutral-700 space-y-1">
                <p className="font-bold text-neutral-900 mb-1">{address.full_name}</p>
                <p>{address.address_line1}</p>
                {address.address_line2 && <p>{address.address_line2}</p>}
                <p>{address.city}, {address.state} {address.pincode}</p>
                <p className="pt-2 font-medium">Phone: {address.phone}</p>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">No address details found.</p>
            )}
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-neutral-900 mb-4 flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" /> Payment Info
            </h2>
            <div className="text-sm text-neutral-700 space-y-3">
              <div className="flex justify-between">
                <span className="text-neutral-500">Method</span>
                <span className="font-medium">{payment?.payment_method || 'Online'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Status</span>
                <span className={`font-bold ${order.payment_status === 'Success' ? 'text-success' : order.payment_status === 'Failed' ? 'text-error' : 'text-warning'}`}>
                  {order.payment_status}
                </span>
              </div>
              {payment?.transaction_id && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">Transaction ID</span>
                  <span className="font-medium text-xs break-all max-w-[150px] text-right">{payment.transaction_id}</span>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-neutral-900 mb-4">Order Summary</h2>
            <div className="space-y-3 text-sm text-neutral-700">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-medium">{formatCurrencyINR(baseTotal)}</span>
              </div>
              {Number(order.discount) > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount</span>
                  <span className="font-medium">-{formatCurrencyINR(Number(order.discount) || 0)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>GST (18%)</span>
                <span className="font-medium">{formatCurrencyINR(gstAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className="font-medium text-success">{Number(order.delivery_charge) === 0 ? 'Free' : formatCurrencyINR(Number(order.delivery_charge) || 0)}</span>
              </div>
              <div className="my-3 border-t border-gray-200 pt-3 flex justify-between items-center">
                <span className="font-bold text-neutral-900">Grand Total</span>
                <span className="text-lg font-bold text-primary">{formatCurrencyINR(Number(order.grand_total) || 0)}</span>
              </div>
              {isCodPending && (
                <div className="flex justify-between items-center text-xs font-semibold text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-100">
                  <span>Balance Due on Delivery</span>
                  <span>{formatCurrencyINR(Number(order.grand_total) || 0)}</span>
                </div>
              )}
            </div>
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
                <h3 className="font-bold text-lg text-gray-900">Cancel Order #{order.order_number}?</h3>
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
                    Full Refund: {formatCurrencyINR(Number(order.grand_total) || 0)}
                  </p>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    A full refund of {formatCurrencyINR(Number(order.grand_total) || 0)} will be credited back to your original payment source within 5–7 working days via Razorpay.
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