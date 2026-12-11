"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Truck,
  XCircle,
} from "lucide-react";
import {
  ORDER_STATUS_META,
  formatDateTime,
  formatVnd,
  type OrderDto,
  type OrderStatusType,
} from "@/lib/types/commerce";

interface OrdersTableProps {
  orders: OrderDto[];
  loading: boolean;
  statusFilter: OrderStatusType | "ALL";
  onFilterChange: (status: OrderStatusType | "ALL") => void;
  onRefresh: () => void;
  onReleaseExpired: () => Promise<void>;
  onOrderAction: (
    orderId: string,
    action: "ship" | "complete" | "cancel",
  ) => Promise<void>;
}

const FILTER_OPTIONS: Array<{ value: OrderStatusType | "ALL"; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "PENDING", label: "PENDING" },
  { value: "CONFIRMED", label: "CONFIRMED" },
  { value: "SHIPPING", label: "SHIPPING" },
  { value: "COMPLETED", label: "COMPLETED" },
  { value: "CANCELLED", label: "CANCELLED" },
];

export function OrdersTable({
  orders,
  loading,
  statusFilter,
  onFilterChange,
  onRefresh,
  onReleaseExpired,
  onOrderAction,
}: OrdersTableProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [releasingExpired, setReleasingExpired] = useState(false);

  async function handleAction(
    orderId: string,
    action: "ship" | "complete" | "cancel",
  ) {
    const key = `${orderId}:${action}`;
    setBusyKey(key);
    try {
      await onOrderAction(orderId, action);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReleaseExpiredClick() {
    setReleasingExpired(true);
    try {
      await onReleaseExpired();
    } finally {
      setReleasingExpired(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((option) => {
            const active = statusFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onFilterChange(option.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReleaseExpiredClick}
            disabled={releasingExpired}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            {releasingExpired ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
            Nhả đơn PENDING quá hạn
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Mã đơn / Thời gian</th>
              <th className="px-4 py-3">Khách hàng</th>
              <th className="px-4 py-3">Sản phẩm (Ảnh chụp giá)</th>
              <th className="px-4 py-3 text-right">Tổng tiền</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác State Machine</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {loading
                    ? "Đang tải danh sách đơn hàng..."
                    : "Không có đơn hàng nào khớp bộ lọc."}
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const statusMeta = ORDER_STATUS_META[order.status];
                const isExpiredPending =
                  order.status === "PENDING" &&
                  new Date(order.expiresAt).getTime() <= Date.now();

                return (
                  <tr key={order.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs font-bold text-slate-900">
                        {order.orderCode}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Tạo: {formatDateTime(order.createdAt)}
                      </p>
                      {order.status === "PENDING" && (
                        <p
                          className={`mt-0.5 text-xs ${
                            isExpiredPending
                              ? "font-semibold text-rose-600"
                              : "text-amber-700"
                          }`}
                        >
                          Hạn: {formatDateTime(order.expiresAt)}
                          {isExpiredPending ? " (Quá hạn)" : ""}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold text-slate-900">
                        {order.customerName}
                      </p>
                      <p className="text-slate-600">{order.customerPhone}</p>
                      <p className="mt-0.5 max-w-xs text-slate-500">
                        {order.shippingAddress}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <ul className="space-y-1 text-xs">
                        {order.items.map((item) => (
                          <li key={item.id} className="text-slate-700">
                            <span className="font-medium text-slate-900">
                              {item.productNameSnapshot}
                            </span>{" "}
                            <span className="text-slate-500">
                              ({formatVnd(item.unitPrice)} × {item.quantity})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>

                    <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                      {formatVnd(order.totalAmount)}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                      >
                        {order.status}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {order.status === "CONFIRMED" && (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => handleAction(order.id, "ship")}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {busyKey === `${order.id}:ship` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Truck className="h-3.5 w-3.5" />
                            )}
                            Giao hàng
                          </button>
                        )}

                        {order.status === "SHIPPING" && (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => handleAction(order.id, "complete")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {busyKey === `${order.id}:complete` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            Hoàn tất
                          </button>
                        )}

                        {(order.status === "PENDING" ||
                          order.status === "CONFIRMED") && (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => handleAction(order.id, "cancel")}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            {busyKey === `${order.id}:cancel` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            Hủy &amp; Hoàn kho
                          </button>
                        )}

                        {(order.status === "COMPLETED" ||
                          order.status === "CANCELLED") && (
                          <span className="text-xs text-slate-400">
                            Trạng thái cuối
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
