import { Link } from 'react-router';
import { Package, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function OrderHistory() {
  const { user } = useAuth();
  // Mock orders
  const orders: any[] = []; 

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-surface min-h-[70vh]">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Orders</h1>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-neutral-300/60 bg-white py-20 px-4 text-center shadow-sm">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/5">
            <Package className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-neutral-900 mb-2">No orders found</h2>
          <p className="text-sm text-neutral-600 mb-8">You haven't placed any orders yet.</p>
          <Link to="/products" className="btn-primary px-8">START SHOPPING</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Map through orders here */}
        </div>
      )}
    </div>
  );
}