import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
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
import { useBranch } from '../contexts/BranchContext';
import type { DashboardKPIs, Order } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';

export default function Dashboard() {
  const { user } = useAuth();

  const { selectedBranchId } = useBranch();

  const { data: branches } = useQuery({
    queryKey: ['admin', 'branches'],
    queryFn: () => apiClient.get<any[]>('/settings/branches'),
    enabled: user?.role === 'Owner' || (user?.role as string) === 'System Owner',
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'dashboard', selectedBranchId],
    queryFn: () =>
      apiClient.get<DashboardKPIs>(
        `/admin/dashboard${selectedBranchId !== 'ALL' ? `?branchId=${selectedBranchId}` : ''}`
      ),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg bg-error-light border border-error/20 p-6 text-center">
        <p className="text-sm text-error">Failed to load dashboard data.</p>
        <p className="mt-1 text-xs text-neutral-600">
          {error instanceof Error ? error.message : 'Unknown error'}
        </p>
      </div>
    );
  }

  const kpis = data!;
  const selectedBranchName = branches?.find((b: any) => b.id === selectedBranchId)?.branch_name || branches?.find((b: any) => b.id === selectedBranchId)?.branchName || 'the selected branch';

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900 font-display">
            Welcome back, {user?.fullName?.split(' ')[0] ?? 'Admin'}
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            Here's what's happening
            {user?.role === 'Branch Manager'
              ? ' at your branch'
              : selectedBranchId !== 'ALL'
              ? ` at ${selectedBranchName}`
              : ' across all branches'}
            .
          </p>
        </div>
        {user?.role === 'Owner' && <BranchSwitcher />}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Revenue"
          value={formatCurrencyINR(kpis.totalRevenue)}
          icon="₹"
          color="primary"
        />
        <KpiCard
          label="Total Orders"
          value={String(kpis.totalOrders)}
          icon="📦"
          color="primary"
        />
        <KpiCard
          label="Low Stock Items"
          value={String(kpis.lowStockCount)}
          icon="⚠️"
          color={kpis.lowStockCount > 0 ? 'warning' : 'success'}
        />
        <KpiCard
          label="Active Products"
          value={String(kpis.activeProductCount)}
          icon="🏷️"
          color="primary"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Revenue Chart */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-neutral-900 mb-4">
            Recent Orders Revenue
          </h3>
          {kpis.recentOrders.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={kpis.recentOrders
                  .filter((o: any) => (o.order_status || o.orderStatus || '').toLowerCase() !== 'cancelled')
                  .slice()
                  .reverse()
                  .map((o: any) => ({
                    name: (o.order_number || o.orderNumber) ? (o.order_number || o.orderNumber).slice(-6) : (o.id?.slice(-6) ?? 'N/A'),
                    revenue: Number(o.grand_total ?? o.grandTotal ?? o.total_amount ?? o.totalAmount ?? 0),
                  }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#C3BBC0" />
                {/* @ts-ignore */}
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#61565D' }}
                />
                {/* @ts-ignore */}
                <YAxis
                  tick={{ fontSize: 11, fill: '#61565D' }}
                  tickFormatter={(v: any) => `₹${v}`}
                />
                {/* @ts-ignore */}
                <Tooltip
                  formatter={(v: any) => [formatCurrencyINR(Number(v)), 'Revenue']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #C3BBC0',
                    fontSize: '12px',
                  }}
                />
                {/* @ts-ignore */}
                <Bar
                  dataKey="revenue"
                  fill="#3D0324"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No orders yet." />
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-neutral-900 mb-4">
            Low Stock Alerts
            {kpis.lowStockCount > 0 && (
              <span className="ml-2 badge-warning">{kpis.lowStockCount}</span>
            )}
          </h3>
          {kpis.lowStockItems.length > 0 ? (
            <div className="space-y-2 max-h-[260px] overflow-y-auto scrollbar-thin">
              {kpis.lowStockItems.map((item: any, i: number) => (
                <Link
                  to={`/inventory?search=${item.sku}`}
                  key={`${item.variantId}-${item.branchId}-${i}`}
                  className="flex items-center justify-between rounded-lg bg-warning-light/50 px-3 py-2 hover:bg-warning-light transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-900 truncate">
                      {item.productName}
                    </p>
                    <p className="text-xs text-neutral-600">
                      {item.sku} · {item.color}
                      {user?.role === 'Owner' && ` · ${item.branchName}`}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 ml-3 text-sm font-semibold ${item.availableQuantity === 0
                        ? 'text-error'
                        : 'text-warning'
                      }`}
                  >
                    {item.availableQuantity} left
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState message="All stock levels are healthy." />
          )}
        </div>

        {/* Top Selling Products */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#3B0B24]" />
              Top Selling Products
            </h3>
            <span className="text-[11px] text-neutral-500 font-medium bg-neutral-100 px-2 py-0.5 rounded">
              By Units Sold
            </span>
          </div>

          {(kpis.topSellingProducts && kpis.topSellingProducts.length > 0) ? (
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto scrollbar-thin pr-1">
              {kpis.topSellingProducts.map((prod: any, idx: number) => (
                <div
                  key={prod.productId || idx}
                  className="flex items-center justify-between rounded-lg bg-neutral-50/70 border border-neutral-200/60 p-2.5 hover:bg-neutral-100/70 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex items-center justify-center w-5 h-5 rounded-full bg-rose-100 text-[#3B0B24] font-bold text-xs shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 truncate">
                        {prod.productName}
                      </p>
                      <p className="text-xs text-neutral-600 mt-0.5">
                        <span className="font-semibold text-[#3B0B24]">{prod.totalUnitsSold}</span> units sold
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-3">
                    <span className="text-sm font-semibold text-neutral-900 font-mono">
                      {formatCurrencyINR(prod.totalRevenue)}
                    </span>
                    <span className="block text-[10px] text-neutral-400">Revenue</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No sales data recorded yet." />
          )}
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-300/40">
          <h3 className="text-sm font-semibold text-neutral-900">
            Recent Orders
          </h3>
        </div>
        {kpis.recentOrders.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-300/40 bg-neutral-50/50">
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">
                    Order #
                  </th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">
                    Date
                  </th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">
                    Status
                  </th>
                  <th className="text-left px-5 py-3 font-medium text-neutral-600">
                    Payment
                  </th>
                  <th className="text-right px-5 py-3 font-medium text-neutral-600">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-300/30">
                {kpis.recentOrders.map((order: any) => (
                  <tr
                    key={order.id}
                    className="hover:bg-neutral-50/50 transition-colors"
                  >
                    <td className="px-5 py-3 font-medium text-neutral-900">
                      {order.order_number || order.orderNumber || order.id}
                    </td>
                    <td className="px-5 py-3 text-neutral-600">
                      {new Date(order.created_at || order.createdAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3">
                      <OrderStatusBadge status={order.order_status || order.orderStatus} />
                    </td>
                    <td className="px-5 py-3">
                      <PaymentStatusBadge status={order.payment_status || order.paymentStatus} />
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-neutral-900">
                      {formatCurrencyINR(Number(order.grand_total ?? order.grandTotal ?? order.total_amount ?? order.totalAmount ?? 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8">
            <EmptyState message="No orders to display." />
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-components                                                      */
/* ------------------------------------------------------------------ */

function KpiCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string;
  icon: string;
  color: 'primary' | 'warning' | 'success';
}) {
  const bgMap = {
    primary: 'bg-primary/5',
    warning: 'bg-warning-light',
    success: 'bg-success-light',
  };

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-neutral-600 uppercase tracking-wider">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold text-neutral-900">{value}</p>
        </div>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg text-lg ${bgMap[color]}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function OrderStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Pending: 'badge-warning',
    Confirmed: 'badge bg-blue-50 text-blue-700',
    Processing: 'badge bg-blue-50 text-blue-700',
    'Ready for Dispatch': 'badge bg-blue-50 text-blue-700',
    Shipped: 'badge bg-indigo-50 text-indigo-700',
    Delivered: 'badge-success',
    Cancelled: 'badge-error',
  };
  return <span className={map[status] ?? 'badge-neutral'}>{status}</span>;
}

function PaymentStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Pending: 'badge-warning',
    Success: 'badge-success',
    Failed: 'badge-error',
  };
  return <span className={map[status] ?? 'badge-neutral'}>{status}</span>;
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="h-12 w-12 rounded-full bg-neutral-50 flex items-center justify-center text-xl mb-3">
        📋
      </div>
      <p className="text-sm text-neutral-600">{message}</p>
    </div>
  );
}

function BranchSwitcher() {
  const { selectedBranchId, setSelectedBranchId } = useBranch();
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingBranchId, setPendingBranchId] = useState<string>('');
  const [isSwitching, setIsSwitching] = useState(false);

  const { data: branches } = useQuery({
    queryKey: ['admin', 'branches'],
    queryFn: () => apiClient.get<any[]>('/settings/branches'),
  });

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val !== selectedBranchId) {
      setPendingBranchId(val);
      setIsModalOpen(true);
    }
  };

  const confirmSwitch = async () => {
    setIsSwitching(true);
    // Update context & local storage
    setSelectedBranchId(pendingBranchId);
    // Invalidate all admin queries to refetch data with new branch context
    await queryClient.invalidateQueries();
    setIsSwitching(false);
    setIsModalOpen(false);
  };

  const getBranchName = (id: string) => {
    if (id === 'ALL') return 'All Branches';
    const b = branches?.find((b) => b.id === id);
    return b ? (b.branchName ?? b.branch_name) : id;
  };

  return (
    <div className="relative mr-2 shrink-0">
      <select
        value={selectedBranchId}
        onChange={handleSelectChange}
        className="appearance-none bg-white border border-slate-300 text-slate-700 text-sm rounded-md pl-3 pr-8 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary shadow-sm cursor-pointer"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`,
          backgroundPosition: 'right 0.5rem center',
          backgroundRepeat: 'no-repeat',
          backgroundSize: '1.5em 1.5em',
        }}
      >
        <option value="ALL">All Branches</option>
        {branches?.map((b) => (
          <option key={b.id} value={b.id}>
            {b.branchName ?? b.branch_name}
          </option>
        ))}
      </select>

      {/* Confirmation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm p-6 relative">
            <h3 className="text-lg font-semibold text-neutral-900 mb-2">Switch Branch?</h3>
            <p className="text-sm text-neutral-600 mb-6 text-left whitespace-normal">
              Are you sure you want to switch the dashboard view to <span className="font-semibold text-neutral-800">{getBranchName(pendingBranchId)}</span>?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 rounded-md transition-colors"
                onClick={() => setIsModalOpen(false)}
                disabled={isSwitching}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary/90 rounded-md transition-colors flex items-center gap-2"
                onClick={confirmSwitch}
                disabled={isSwitching}
              >
                {isSwitching && (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                )}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
