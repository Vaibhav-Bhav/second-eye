import { Link } from 'react-router';
import { Package, ChevronRight, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { formatCurrencyINR } from '@secondeye/utils';

export default function OrderHistory() {
  const { user } = useAuth();
  
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['user-orders', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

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

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-cream-light min-h-[70vh]">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Orders</h1>

      {isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-cream-border bg-cream-surface py-20 px-4 text-center shadow-sm">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/5">
            <Package className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-neutral-900 mb-2">No orders found</h2>
          <p className="text-sm text-neutral-600 mb-8">You haven't placed any orders yet.</p>
          <Link to="/products" className="btn-primary px-8">START SHOPPING</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order: any) => (
            <Link 
              key={order.id} 
              to={`/orders/${order.id}`}
              className="flex items-center justify-between rounded-xl border border-cream-border bg-cream-surface p-4 sm:p-6 hover:border-primary/30 hover:shadow-sm transition-all group"
            >
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="font-bold text-neutral-900">Order #{order.order_number}</h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${getStatusColor(order.order_status)}`}>
                    {order.order_status}
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mb-1">
                  Placed on {new Date(order.created_at).toLocaleDateString('en-IN', {
                    year: 'numeric', month: 'short', day: 'numeric'
                  })}
                </p>
                <p className="text-sm font-medium text-primary">
                  {order.order_items?.length || 0} item(s) • {formatCurrencyINR(Number(order.grand_total) || 0)}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-neutral-400 group-hover:text-primary transition-colors" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}