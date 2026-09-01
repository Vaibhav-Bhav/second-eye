import { Link, useParams } from 'react-router';
import { ArrowLeft, Download, MapPin, Package, CreditCard, Truck, AlertCircle, Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { formatCurrencyINR } from '@secondeye/utils';

export default function OrderDetail() {
  const { id } = useParams();

  const { data: order, isLoading, isPending, isFetching, error } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id, order_number, subtotal, discount, gst, delivery_charge, grand_total, order_status, payment_status, created_at,
          addresses (*),
          payment_transactions (*),
          order_items (
            id, quantity, unit_price, total_price, prescription,
            product_variants (
              id, color, sku,
              products ( product_name ),
              product_images ( image_url, is_primary )
            ),
            lens_options ( lens_name ),
            lens_packages ( name, price )
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      
      // Strict check for relational data to prevent race condition showing empty items
      if (!data.order_items || data.order_items.length === 0 || !data.addresses || (Array.isArray(data.addresses) && data.addresses.length === 0)) {
        throw new Error('Order data not fully synced yet');
      }

      return data as any;
    },
    enabled: !!id,
    retry: 5,
    retryDelay: 1000,
  });

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 lg:px-8 bg-cream-light min-h-screen text-center">
        <AlertCircle className="h-12 w-12 text-error mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-neutral-900 mb-2">Order Not Found</h1>
        <p className="text-neutral-600 mb-6">We couldn't find the order you're looking for.</p>
        <Link to="/orders" className="btn-primary px-6">Back to Orders</Link>
      </div>
    );
  }

  if (isLoading || isPending || isFetching || !order) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center bg-cream-light gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-neutral-600 font-medium animate-pulse">Verifying your order details...</p>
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
      case 'Delivered': return 'bg-success/10 text-success';
      case 'Cancelled': return 'bg-error/10 text-error';
      default: return 'bg-neutral-100 text-neutral-600';
    }
  };

  const totalAmount = Number(order.subtotal) || 0;
  const baseTotal = totalAmount / 1.18;
  const gstAmount = totalAmount - baseTotal;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 lg:px-8 bg-cream-light min-h-screen">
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
            <button className="flex items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-primary hover:bg-neutral-50 transition-colors">
              <Download className="h-4 w-4" /> INVOICE
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Items & Summary */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-cream-border bg-cream-surface p-6 shadow-sm">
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
                  <div key={item.id} className="flex gap-4 border-b border-cream-border pb-6 last:border-0 last:pb-0">
                    <div className="h-24 w-24 shrink-0 rounded-xl bg-cream-light border border-cream-border p-2">
                      {primaryImg ? (
                        <img src={primaryImg} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-neutral-400">No img</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-primary text-lg truncate">{product?.product_name || 'Product'}</p>
                      <p className="text-sm text-neutral-600 mt-0.5">Color: {variant?.color} • SKU: {variant?.sku}</p>
                      
                      {lensOpt && (
                        <div className="mt-2 inline-flex flex-col gap-1 rounded-md bg-neutral-50 px-3 py-2 text-xs border border-neutral-200 w-full sm:w-auto">
                          <p className="font-semibold text-neutral-700">Lens: <span className="font-normal">{lensOpt.lens_name}</span></p>
                          {lensPkg && <p className="font-semibold text-neutral-700">Package: <span className="font-normal">{lensPkg.name}</span></p>}
                          {item.prescription && (
                            <p className="font-semibold text-neutral-700">Power: <span className="font-normal">{item.prescription.type === 'later' ? 'Submitted Later' : item.prescription.type === 'upload' ? 'Uploaded' : 'Manual Entry'}</span></p>
                          )}
                        </div>
                      )}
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
          <div className="rounded-2xl border border-cream-border bg-cream-surface p-6 shadow-sm">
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

          <div className="rounded-2xl border border-cream-border bg-cream-surface p-6 shadow-sm">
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

          <div className="rounded-2xl border border-cream-border bg-cream-surface p-6 shadow-sm">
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
              <div className="my-3 border-t border-cream-border pt-3 flex justify-between items-center">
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