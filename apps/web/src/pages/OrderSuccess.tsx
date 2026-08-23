import { useParams, Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle, Package, ArrowRight, ShoppingBag } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR } from '@secondeye/utils';

export default function OrderSuccess() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();

  const { data: order, isLoading } = useQuery({
    queryKey: ['order', orderId],
    queryFn: async () => {
      if (!orderId || !user) return null;
      const { data, error } = await supabase
        .from('orders')
        .select('id, order_number, grand_total, order_status, payment_status, created_at')
        .eq('id', orderId)
        .eq('user_id', user.id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!orderId && !!user,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      {/* Animated Success Icon */}
      <div className="mb-8 flex justify-center">
        <div className="relative">
          <div className="absolute inset-0 animate-ping rounded-full bg-success/20" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-success/10">
            <CheckCircle className="h-14 w-14 text-success" />
          </div>
        </div>
      </div>

      <h1 className="font-display text-3xl font-bold text-primary mb-3">
        Order Placed Successfully!
      </h1>
      <p className="text-neutral-600 mb-8">
        Thank you for your purchase. Your eyewear is on its way!
      </p>

      {order && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 mb-8 text-left shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/5">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-xs text-neutral-500">Order Number</p>
              <p className="font-display text-lg font-bold text-primary">{order.order_number}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm border-t border-neutral-100 pt-4">
            <div>
              <p className="text-neutral-500">Amount Paid</p>
              <p className="font-bold text-neutral-900">{formatCurrencyINR(order.grand_total)}</p>
            </div>
            <div>
              <p className="text-neutral-500">Payment Status</p>
              <p className="font-bold text-success capitalize">{order.payment_status}</p>
            </div>
            <div>
              <p className="text-neutral-500">Order Status</p>
              <p className="font-bold text-neutral-900">{order.order_status}</p>
            </div>
            <div>
              <p className="text-neutral-500">Placed On</p>
              <p className="font-bold text-neutral-900">
                {new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Link
          to={`/orders/${orderId}`}
          className="flex items-center justify-center gap-2 rounded-lg bg-primary px-8 py-3.5 text-sm font-bold text-white hover:bg-primary-hover transition-colors"
        >
          <Package className="h-4 w-4" /> View Order Details
        </Link>
        <Link
          to="/products"
          className="flex items-center justify-center gap-2 rounded-lg border border-neutral-300 px-8 py-3.5 text-sm font-bold text-neutral-700 hover:bg-neutral-50 transition-colors"
        >
          <ShoppingBag className="h-4 w-4" /> Continue Shopping
        </Link>
      </div>
    </div>
  );
}
