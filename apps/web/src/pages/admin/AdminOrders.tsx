import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatCurrencyINR } from '@secondeye/utils';
import { supabase } from '../../lib/supabase';
import { toast } from 'sonner';
import { 
  ChevronDown, ChevronUp, Package, 
  MapPin, Phone, FileText, CheckCircle, Clock, Truck 
} from 'lucide-react';

export default function AdminOrders() {
  const queryClient = useQueryClient();
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('All');

  // Fetch orders with all details (items, variants, prescriptions)
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          user:users!orders_user_id_fkey(full_name, phone, email),
          items:order_items(
            *,
            product_variants(products(product_name), color),
            lens_options(lens_name),
            lens_packages(name, price),
            prescriptions(*)
          )
        `)
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      return data;
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string, status: string }) => {
      const { error } = await supabase
        .from('orders')
        .update({ order_status: status as any })
        .eq('id', orderId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      toast.success('Order status updated');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update order status');
    }
  });

  const toggleRow = (id: string) => {
    setExpandedOrderId(expandedOrderId === id ? null : id);
  };

  const getStatusBadge = (status?: string | null) => {
    switch ((status || '').toLowerCase()) {
      case 'pending': return <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-xs font-bold flex items-center gap-1 w-max"><Clock className="w-3 h-3"/> Pending</span>;
      case 'processing': return <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold flex items-center gap-1 w-max"><Package className="w-3 h-3"/> Processing</span>;
      case 'shipped': return <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-bold flex items-center gap-1 w-max"><Truck className="w-3 h-3"/> Shipped</span>;
      case 'delivered': return <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-bold flex items-center gap-1 w-max"><CheckCircle className="w-3 h-3"/> Delivered</span>;
      default: return <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-bold">{status || 'Unknown'}</span>;
    }
  };

  const filteredOrders = statusFilter === 'All' 
    ? orders 
    : orders.filter((o: any) => (o.order_status || o.status || '').toLowerCase() === (statusFilter || '').toLowerCase());

  if (isLoading) {
    return <div className="p-8 text-center text-gray-500">Loading orders...</div>;
  }

  return (
    <div className="p-8 max-w-7xl mx-auto min-h-screen bg-gray-50">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Order Management</h1>
          <p className="text-sm text-gray-500 mt-1">Review incoming orders and update fulfillment status.</p>
        </div>
        <div className="flex gap-2">
          {['All', 'Pending', 'Processing', 'Shipped', 'Delivered'].map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === status 
                  ? 'bg-[#3D0324] text-white' 
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Order ID</th>
              <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Date</th>
              <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Customer</th>
              <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Total Amount</th>
              <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
              <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">No orders found.</td>
              </tr>
            ) : filteredOrders.map((order: any) => (
              <React.Fragment key={order.id}>
                {/* Main Row */}
                <tr className={`hover:bg-gray-50 transition-colors cursor-pointer ${expandedOrderId === order.id ? 'bg-primary/5' : ''}`} onClick={() => toggleRow(order.id)}>
                  <td className="p-4 text-sm font-medium text-gray-900">#{order.id.split('-')[0]}</td>
                  <td className="p-4 text-sm text-gray-500">{new Date(order.created_at).toLocaleDateString()}</td>
                  <td className="p-4">
                    <div className="text-sm font-bold text-gray-900">{order.user?.full_name || 'Unknown'}</div>
                    <div className="text-xs text-gray-500">{order.user?.phone || 'No Phone'}</div>
                  </td>
                  <td className="p-4 text-sm font-bold text-[#3D0324]">{formatCurrencyINR(order.total_amount)}</td>
                  <td className="p-4">{getStatusBadge(order.order_status || order.status)}</td>
                  <td className="p-4 text-right">
                    <button className="p-2 text-gray-400 hover:text-primary transition-colors">
                      {expandedOrderId === order.id ? <ChevronUp className="w-5 h-5"/> : <ChevronDown className="w-5 h-5"/>}
                    </button>
                  </td>
                </tr>
                
                {/* Expanded Details Row */}
                {expandedOrderId === order.id && (
                  <tr>
                    <td colSpan={6} className="p-0 border-b-2 border-primary/20">
                      <div className="bg-gray-50/50 p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in slide-in-from-top-2 duration-200">
                        
                        {/* Items Column */}
                        <div className="lg:col-span-2 space-y-4">
                          <h3 className="font-bold text-gray-900 flex items-center gap-2"><Package className="w-4 h-4"/> Order Items</h3>
                          <div className="space-y-3">
                            {order.items?.map((item: any) => {
                              const product = Array.isArray(item.product_variants) ? item.product_variants[0]?.products : item.product_variants?.products;
                              const productName = Array.isArray(product) ? product[0]?.product_name : product?.product_name;
                              const color = Array.isArray(item.product_variants) ? item.product_variants[0]?.color : item.product_variants?.color;
                              
                              const lensOption = Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options;
                              const lensPackage = Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages;
                              const prescription = Array.isArray(item.prescriptions) ? item.prescriptions[0] : item.prescriptions;

                              return (
                                <div key={item.id} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col md:flex-row gap-4 justify-between">
                                  <div>
                                    <p className="font-bold text-gray-900">{productName || 'Unknown Product'}</p>
                                    <p className="text-sm text-gray-500 mt-1">Color: {color || 'N/A'} • Qty: {item.quantity}</p>
                                    
                                    {lensOption && (
                                      <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                                        <p className="text-xs font-bold text-blue-900 uppercase tracking-wider mb-1">Lenses Added</p>
                                        <p className="text-sm text-blue-800">
                                          {lensOption.lens_name} {lensPackage ? `+ ${lensPackage.name}${lensPackage.price ? ` (₹${Number(lensPackage.price).toLocaleString('en-IN')})` : ''}` : ''}
                                        </p>
                                      </div>
                                    )}
                                  </div>

                                  {/* Prescription Block */}
                                  {(item.prescription_type === 'manual' || item.prescription_type === 'upload' || item.prescription_type === 'saved') && prescription && (
                                    <div className="min-w-[200px] bg-amber-50 rounded-lg p-3 border border-amber-100">
                                      <p className="text-xs font-bold text-amber-900 mb-2 uppercase tracking-wider">Prescription Details</p>
                                      <div className="space-y-1 text-sm text-amber-800">
                                        <p><span className="font-semibold">OD:</span> {prescription.details?.odSph || prescription.od_sph || '0'} SPH | {prescription.details?.odCyl || '0'} CYL | {prescription.details?.odAxis || '0'} AXIS</p>
                                        <p><span className="font-semibold">OS:</span> {prescription.details?.osSph || prescription.os_sph || '0'} SPH | {prescription.details?.osCyl || '0'} CYL | {prescription.details?.osAxis || '0'} AXIS</p>
                                        {prescription.details?.pd && <p><span className="font-semibold">PD:</span> {prescription.details.pd}</p>}
                                      </div>
                                      
                                      {prescription.image_url && (
                                        <button 
                                          onClick={() => window.open(prescription.image_url, '_blank')}
                                          className="mt-3 w-full flex items-center justify-center gap-1 bg-white border border-amber-200 text-amber-700 py-1.5 rounded-md text-xs font-bold hover:bg-amber-100 transition-colors"
                                        >
                                          <FileText className="w-3 h-3"/> View Uploaded Rx
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {item.prescription_type === 'later' && (
                                    <div className="min-w-[200px] bg-gray-100 rounded-lg p-3 border border-gray-200 flex flex-col items-center justify-center text-center">
                                      <Clock className="w-6 h-6 text-gray-400 mb-2"/>
                                      <p className="text-sm font-medium text-gray-600">To be provided later</p>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Customer & Actions Column */}
                        <div className="space-y-6">
                          <div className="bg-white border border-gray-200 rounded-xl p-4">
                            <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><MapPin className="w-4 h-4"/> Shipping Details</h3>
                            <div className="text-sm text-gray-600 space-y-1">
                              <p className="font-medium text-gray-900">{order.shipping_address?.full_name}</p>
                              <p>{order.shipping_address?.address_line1}</p>
                              {order.shipping_address?.address_line2 && <p>{order.shipping_address.address_line2}</p>}
                              <p>{order.shipping_address?.city}, {order.shipping_address?.state} {order.shipping_address?.pincode}</p>
                              <p className="pt-2 flex items-center gap-1"><Phone className="w-3 h-3"/> {order.shipping_address?.phone}</p>
                            </div>
                          </div>

                          <div className="bg-white border border-gray-200 rounded-xl p-4">
                            <h3 className="font-bold text-gray-900 mb-3">Update Status</h3>
                            <select 
                              className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-medium outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                              value={order.order_status || order.status || 'pending'}
                              onChange={(e) => updateStatusMutation.mutate({ orderId: order.id, status: e.target.value })}
                              disabled={updateStatusMutation.isPending}
                            >
                              <option value="pending">Pending</option>
                              <option value="processing">Processing</option>
                              <option value="shipped">Shipped</option>
                              <option value="delivered">Delivered</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>
                        </div>

                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
