import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Package,
  Search,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import Card from '../ui/Card';
import Chip from '../ui/Chip';
import { Badge, StatusPill } from '../ui/Badge';
import Drawer from '../ui/Drawer';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';

const STATUS_OPTIONS = [
  { value: 'placed', label: 'Placed' },
  { value: 'packed', label: 'Packed' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function OrdersTab({
  currency = 'INR',
  onAuthError,
  refreshSignal = 0,
  highlightedOrderCode = '',
}) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/admin/orders/${qs}`, { auth: true });
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (onAuthError) onAuthError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, onAuthError]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, refreshSignal]);

  const stats = useMemo(() => {
    const counts = { placed: 0, packed: 0, out_for_delivery: 0, delivered: 0 };
    orders.forEach((o) => {
      if (counts[o.status] !== undefined) counts[o.status] += 1;
    });
    return counts;
  }, [orders]);

  const applyStatusChange = async (orderId, newStatus) => {
    setUpdatingId(orderId);
    try {
      const updated = await apiRequest(`/admin/orders/${orderId}/status/`, {
        method: 'PATCH',
        body: { status: newStatus },
        auth: true,
      });
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updated);
      }
      await loadOrders();
    } catch (err) {
      if (onAuthError) onAuthError(err);
    } finally {
      setUpdatingId(null);
      setCancelTarget(null);
    }
  };

  const handleSelectStatus = (order, newStatus) => {
    if (newStatus === 'cancelled' && order.status !== 'cancelled') {
      setCancelTarget(order);
      return;
    }
    applyStatusChange(order.id, newStatus);
  };

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="p-4" className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[12px] bg-status-placed-tint text-status-placed flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-muted">New orders</div>
            <div className="font-heading text-2xl text-ink">{stats.placed}</div>
          </div>
        </Card>

        <Card padding="p-4" className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[12px] bg-amber-tint text-[#9A6700] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-muted">Packed</div>
            <div className="font-heading text-2xl text-ink">{stats.packed}</div>
          </div>
        </Card>

        <Card padding="p-4" className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[12px] bg-status-delivery-tint text-status-delivery flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-muted">Out for delivery</div>
            <div className="font-heading text-2xl text-ink">{stats.out_for_delivery}</div>
          </div>
        </Card>

        <Card padding="p-4" className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[12px] bg-primary-tint text-primary flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-muted">Delivered</div>
            <div className="font-heading text-2xl text-ink">{stats.delivered}</div>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card padding="p-4" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Chip selected={statusFilter === ''} onClick={() => setStatusFilter('')}>
              All
            </Chip>
            {STATUS_OPTIONS.map((s) => (
              <Chip
                key={s.value}
                selected={statusFilter === s.value}
                onClick={() => setStatusFilter(s.value)}
              >
                {s.label}
              </Chip>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search #ID or phone..."
              aria-label="Search orders"
              className="w-full min-h-[40px] bg-bg border border-border rounded-[12px] pl-9 pr-3 text-sm text-ink"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="No orders yet"
            description="Orders placed by customers in chat will appear here in real time."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-semibold text-muted uppercase tracking-wider">
                    <th className="py-3 pr-3">Order</th>
                    <th className="py-3 pr-3">Customer</th>
                    <th className="py-3 pr-3">Items</th>
                    <th className="py-3 pr-3">Total &amp; Pay</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3">Update</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const isHighlighted =
                      highlightedOrderCode && order.code === highlightedOrderCode;
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrder(order)}
                        className={`border-b border-border/60 cursor-pointer transition-colors duration-500 hover:bg-bg/70 ${
                          isHighlighted ? 'bg-amber-tint/60' : ''
                        }`}
                      >
                        <td className="py-3.5 pr-3 font-semibold text-ink whitespace-nowrap">
                          #{order.code}
                          <div className="text-xs font-normal text-muted">
                            {new Date(order.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="py-3.5 pr-3">
                          <div className="font-medium text-ink">{order.phone}</div>
                          <div className="text-xs text-muted truncate max-w-[200px]">
                            {order.address}
                          </div>
                        </td>
                        <td className="py-3.5 pr-3 text-xs text-ink">
                          {(order.items || [])
                            .map((i) => `${Number(i.quantity)} ${i.unit} ${i.product_name}`)
                            .join(', ')}
                        </td>
                        <td className="py-3.5 pr-3 whitespace-nowrap">
                          <div className="font-semibold text-ink">
                            {currency} {order.total}
                          </div>
                          <Badge tone={order.payment_status === 'paid' ? 'primary' : 'amber'}>
                            {order.payment_method} · {order.payment_status}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-3">
                          <StatusPill status={order.status} />
                        </td>
                        <td
                          className="py-3.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            aria-label={`Change status for order ${order.code}`}
                            value={order.status}
                            disabled={updatingId === order.id}
                            onChange={(e) => handleSelectStatus(order, e.target.value)}
                            className="min-h-[36px] bg-surface border border-border rounded-[10px] px-2.5 text-xs font-semibold text-ink cursor-pointer"
                          >
                            {STATUS_OPTIONS.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  onClick={() => setSelectedOrder(order)}
                  className="bg-bg border border-border rounded-[14px] p-4 space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">#{order.code}</span>
                    <StatusPill status={order.status} />
                  </div>
                  <div className="text-xs text-muted">
                    {order.phone} · {order.address}
                  </div>
                  <div className="text-sm text-ink">
                    {(order.items || [])
                      .map((i) => `${Number(i.quantity)} ${i.unit} ${i.product_name}`)
                      .join(', ')}
                  </div>
                  <div
                    className="flex items-center justify-between pt-2 border-t border-border"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-semibold text-sm text-accent">
                      {currency} {order.total} · {order.payment_method}
                    </span>
                    <select
                      aria-label={`Change status for order ${order.code}`}
                      value={order.status}
                      disabled={updatingId === order.id}
                      onChange={(e) => handleSelectStatus(order, e.target.value)}
                      className="min-h-[36px] bg-surface border border-border rounded-[10px] px-2.5 text-xs font-semibold"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Order Detail Drawer */}
      <Drawer
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order #${selectedOrder.code}` : 'Order details'}
      >
        {selectedOrder && (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between">
              <StatusPill status={selectedOrder.status} />
              <span className="text-xs text-muted">
                {new Date(selectedOrder.created_at).toLocaleString()}
              </span>
            </div>

            <div className="bg-bg border border-border rounded-[14px] p-4 space-y-2">
              <div>
                <span className="text-muted">Phone:</span>{' '}
                <span className="font-semibold">{selectedOrder.phone}</span>
              </div>
              <div>
                <span className="text-muted">Address:</span>{' '}
                <span className="font-medium">{selectedOrder.address}</span>
              </div>
              <div>
                <span className="text-muted">Payment:</span>{' '}
                <span className="font-semibold">
                  {selectedOrder.payment_method} ({selectedOrder.payment_status})
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-ink">Items</h3>
              <div className="border border-border rounded-[14px] divide-y divide-border">
                {(selectedOrder.items || []).map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 flex items-center justify-between"
                  >
                    <span>
                      {Number(item.quantity)} {item.unit} {item.product_name}
                    </span>
                    <span className="font-semibold">
                      {currency} {item.line_total}
                    </span>
                  </div>
                ))}
                <div className="px-4 py-3 flex items-center justify-between bg-bg font-semibold">
                  <span>Total</span>
                  <span className="text-accent">
                    {currency} {selectedOrder.total}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block font-semibold text-ink">Update status</label>
              <select
                value={selectedOrder.status}
                onChange={(e) => handleSelectStatus(selectedOrder, e.target.value)}
                className="w-full min-h-[44px] bg-surface border border-border rounded-[12px] px-3 text-sm font-semibold"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </Drawer>

      {/* Cancel Confirm Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel order?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep order
            </Button>
            <Button
              variant="danger"
              loading={updatingId === cancelTarget?.id}
              onClick={() => applyStatusChange(cancelTarget.id, 'cancelled')}
            >
              Confirm cancel
            </Button>
          </>
        }
      >
        <p className="text-muted">
          Cancelling Order #{cancelTarget?.code} will restore all item stock back to inventory.
        </p>
      </Modal>
    </div>
  );
}

