import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Download, MapPin, Package, CreditCard, AlertCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { formatCurrencyINR } from '@secondeye/utils';
import { OrderTrackingTimeline } from '../components/OrderTrackingTimeline';

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<any>(null);
  const [isDownloading, setIsDownloading] = useState(false);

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

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleDownloadInvoice = async () => {
    try {
      setIsDownloading(true);
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1'}/orders/${id}/invoice`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!res.ok) throw new Error('Failed to download invoice');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice-${order?.order_number || id}.pdf`;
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

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 lg:px-8 bg-gray-50 min-h-screen">
      <div className="mb-6">
        <Link to="/orders" className="inline-flex items-center gap-2 text-sm font-bold text-secondary-dark hover:text-primary transition-colors mb-6">
          <ArrowLeft className="h-4 w-4" /> Back to Orders
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-primary mb-1">
              Order #{order.order_number}
            </h1>
            <p className="text-sm text-neutral-500">
              Placed on {new Date(order.created_at).toLocaleDateString('en-IN', {
                year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
              })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${getStatusColor(order.order_status)}`}>
              {order.order_status}
            </span>
            <button 
              onClick={handleDownloadInvoice}
              disabled={isDownloading}
              className="flex items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-primary hover:bg-neutral-50 transition-colors disabled:opacity-50"
            >
              {isDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} 
              {isDownloading ? 'DOWNLOADING...' : 'INVOICE'}
            </button>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <OrderTrackingTimeline 
          orderStatus={order.order_status} 
          awbCode={order.awb_code} 
          trackingEvents={[]} 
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}