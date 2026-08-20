import { Link, useParams } from 'react-router';
import { ArrowLeft, Download, MapPin, Package } from 'lucide-react';

export default function OrderDetail() {
  const { id } = useParams();

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 lg:px-8 bg-surface min-h-screen">
      <Link to="/orders" className="inline-flex items-center gap-2 text-sm font-bold text-secondary-dark hover:text-primary transition-colors mb-6">
        <ArrowLeft className="h-4 w-4" /> Back to Orders
      </Link>

      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-3xl font-bold text-primary">Order #{id?.slice(0,8) || '12345'}</h1>
        <button className="flex items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-primary hover:bg-neutral-50 transition-colors">
          <Download className="h-4 w-4" /> INVOICE
        </button>
      </div>

      <div className="rounded-2xl border border-neutral-300/60 bg-white p-6 md:p-8 shadow-sm text-center py-20">
        <Package className="h-12 w-12 text-neutral-300 mx-auto mb-4" />
        <p className="text-neutral-600">Order details will populate here once the backend API is connected.</p>
      </div>
    </div>
  );
}