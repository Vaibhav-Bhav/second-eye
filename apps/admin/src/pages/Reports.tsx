import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR } from '@secondeye/utils';

type ReportTab = 'sales' | 'inventory' | 'low-stock' | 'branch' | 'customers';

export default function Reports() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ReportTab>('sales');

  const { data: salesData, isLoading: loadingSales } = useQuery({
    queryKey: ['reports', 'sales'],
    queryFn: () => apiClient.get<any[]>('/reports/sales'),
    enabled: activeTab === 'sales',
  });
  const sales: any[] = Array.isArray(salesData) ? salesData : ((salesData as any)?.data ?? []);

  const { data: inventoryData, isLoading: loadingInv } = useQuery({
    queryKey: ['reports', 'inventory'],
    queryFn: () => apiClient.get<any[]>('/reports/inventory'),
    enabled: activeTab === 'inventory',
  });
  const inventory: any[] = Array.isArray(inventoryData) ? inventoryData : ((inventoryData as any)?.data ?? []);

  const { data: lowStockData, isLoading: loadingLow } = useQuery({
    queryKey: ['reports', 'low-stock'],
    queryFn: () => apiClient.get<any[]>('/reports/low-stock'),
    enabled: activeTab === 'low-stock',
  });
  const lowStock: any[] = Array.isArray(lowStockData) ? lowStockData : ((lowStockData as any)?.data ?? []);

  const { data: branchesData, isLoading: loadingBranches } = useQuery({
    queryKey: ['reports', 'branch-performance'],
    queryFn: () => apiClient.get<any[]>('/reports/branch-performance'),
    enabled: activeTab === 'branch' && user?.role === 'Owner',
  });
  const branches: any[] = Array.isArray(branchesData) ? branchesData : ((branchesData as any)?.data ?? []);

  const { data: customersData, isLoading: loadingCust } = useQuery({
    queryKey: ['reports', 'customers'],
    queryFn: () => apiClient.get<any[]>('/reports/customers'),
    enabled: activeTab === 'customers' && user?.role === 'Owner',
  });
  const customers: any[] = Array.isArray(customersData) ? customersData : ((customersData as any)?.data ?? []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-neutral-900 font-display">Reports & Analytics</h2>
        <p className="text-sm text-neutral-600">Business performance metrics and summaries</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-neutral-300/40 pb-2 overflow-x-auto">
        <button
          className={`btn-ghost text-sm ${activeTab === 'sales' ? 'bg-primary text-white hover:bg-primary hover:text-white' : ''}`}
          onClick={() => setActiveTab('sales')}
        >
          Sales Summary
        </button>
        <button
          className={`btn-ghost text-sm ${activeTab === 'inventory' ? 'bg-primary text-white hover:bg-primary hover:text-white' : ''}`}
          onClick={() => setActiveTab('inventory')}
        >
          Inventory Stock
        </button>
        <button
          className={`btn-ghost text-sm ${activeTab === 'low-stock' ? 'bg-primary text-white hover:bg-primary hover:text-white' : ''}`}
          onClick={() => setActiveTab('low-stock')}
        >
          Low Stock Alerts
        </button>
        {user?.role === 'Owner' && (
          <>
            <button
              className={`btn-ghost text-sm ${activeTab === 'branch' ? 'bg-primary text-white hover:bg-primary hover:text-white' : ''}`}
              onClick={() => setActiveTab('branch')}
            >
              Branch Performance
            </button>
            <button
              className={`btn-ghost text-sm ${activeTab === 'customers' ? 'bg-primary text-white hover:bg-primary hover:text-white' : ''}`}
              onClick={() => setActiveTab('customers')}
            >
              Top Customers
            </button>
          </>
        )}
      </div>

      {/* Content */}
      {activeTab === 'sales' && (
        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold mb-4 text-neutral-900">Sales Trend</h3>
            {loadingSales ? (
              <div className="flex justify-center py-12"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
            ) : !sales || sales.length === 0 ? (
              <p className="text-sm text-neutral-600 text-center py-10">No sales data found.</p>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={sales.slice().reverse().map((s) => ({ date: new Date(s.sale_date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }), revenue: Number(s.revenue) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#C3BBC0" />
                  {/* @ts-ignore */}
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#61565D' }} />
                  {/* @ts-ignore */}
                  <YAxis tick={{ fontSize: 11, fill: '#61565D' }} tickFormatter={(v: any) => `₹${v}`} />
                  {/* @ts-ignore */}
                  <Tooltip formatter={(v: any) => [formatCurrencyINR(Number(v)), 'Revenue']} />
                  {/* @ts-ignore */}
                  <Bar dataKey="revenue" fill="#3D0324" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Date</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Orders</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {(sales ?? []).map((s, idx) => (
                  <tr key={idx} className="hover:bg-neutral-50/50">
                    <td className="px-5 py-3">{new Date(s.sale_date).toLocaleDateString('en-IN')}</td>
                    <td className="px-5 py-3 text-center">{s.order_count}</td>
                    <td className="px-5 py-3 text-right font-medium">{formatCurrencyINR(Number(s.revenue))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'inventory' && (
        <div className="card overflow-hidden">
          {loadingInv ? (
            <div className="flex justify-center py-12"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
          ) : !inventory || inventory.length === 0 ? (
            <p className="text-sm text-neutral-600 text-center py-10">No inventory data.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Product</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">SKU</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Branch</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Available</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Reserved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {inventory.map((i: any) => (
                  <tr key={i.id} className="hover:bg-neutral-50/50">
                    <td className="px-5 py-3 font-medium">{i.product_variants?.products?.product_name ?? '—'}</td>
                    <td className="px-5 py-3 font-mono text-xs text-neutral-600">{i.product_variants?.sku}</td>
                    <td className="px-5 py-3 text-neutral-600">{i.branches?.branch_name ?? '—'}</td>
                    <td className="px-5 py-3 text-center font-semibold">{i.available_quantity}</td>
                    <td className="px-5 py-3 text-center text-neutral-600">{i.reserved_quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'low-stock' && (
        <div className="card overflow-hidden">
          {loadingLow ? (
            <div className="flex justify-center py-12"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
          ) : !lowStock || lowStock.length === 0 ? (
            <p className="text-sm text-neutral-600 text-center py-10">No low stock items! All healthy.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Product</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">SKU</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Branch</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Qty Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {lowStock.map((item: any, idx: number) => (
                  <tr key={idx} className="hover:bg-neutral-50/50 bg-warning-light/20">
                    <td className="px-5 py-3 font-medium">{item.product_name} ({item.color})</td>
                    <td className="px-5 py-3 font-mono text-xs text-neutral-600">{item.sku}</td>
                    <td className="px-5 py-3 text-neutral-600">{item.branch_name}</td>
                    <td className="px-5 py-3 text-center font-bold text-error">{item.available_quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'branch' && (
        <div className="card overflow-hidden">
          {loadingBranches ? (
            <div className="flex justify-center py-12"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Branch</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Date</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Orders</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {(branches ?? []).map((b: any, idx: number) => (
                  <tr key={idx} className="hover:bg-neutral-50/50">
                    <td className="px-5 py-3 font-medium">{b.branch_name}</td>
                    <td className="px-5 py-3 text-neutral-600">{new Date(b.sale_date).toLocaleDateString('en-IN')}</td>
                    <td className="px-5 py-3 text-center">{b.order_count}</td>
                    <td className="px-5 py-3 text-right font-semibold">{formatCurrencyINR(Number(b.revenue))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'customers' && (
        <div className="card overflow-hidden">
          {loadingCust ? (
            <div className="flex justify-center py-12"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Customer</th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">Contact</th>
                  <th className="text-center px-5 py-3 font-medium text-neutral-600">Total Orders</th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">Lifetime Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {(customers ?? []).map((c: any) => (
                  <tr key={c.user_id} className="hover:bg-neutral-50/50">
                    <td className="px-5 py-3 font-medium">{c.users?.full_name ?? 'Guest/Deleted'}</td>
                    <td className="px-5 py-3 text-xs text-neutral-600">{c.users?.email} · {c.users?.phone}</td>
                    <td className="px-5 py-3 text-center">{c.total_orders}</td>
                    <td className="px-5 py-3 text-right font-semibold">{formatCurrencyINR(Number(c.lifetime_value))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
