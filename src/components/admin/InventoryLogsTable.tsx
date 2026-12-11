"use client";

import { RefreshCw } from "lucide-react";
import {
  INVENTORY_CHANGE_META,
  formatDateTime,
  type InventoryLogDto,
  type ProductDto,
} from "@/lib/types/commerce";

interface InventoryLogsTableProps {
  logs: InventoryLogDto[];
  products: ProductDto[];
  loading: boolean;
  selectedProductId: string;
  onProductFilterChange: (productId: string) => void;
  onRefresh: () => void;
}

export function InventoryLogsTable({
  logs,
  products,
  loading,
  selectedProductId,
  onProductFilterChange,
  onRefresh,
}: InventoryLogsTableProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">
            Lọc theo sản phẩm:
          </label>
          <select
            value={selectedProductId}
            onChange={(e) => onProductFilterChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Tất cả sản phẩm</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.sku} — {product.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Làm mới nhật ký
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Thời gian</th>
              <th className="px-4 py-3">Sản phẩm</th>
              <th className="px-4 py-3">Loại biến động</th>
              <th className="px-4 py-3 text-right">Thay đổi</th>
              <th className="px-4 py-3 text-right">Tồn trước → sau</th>
              <th className="px-4 py-3">Đơn liên quan</th>
              <th className="px-4 py-3">Ghi chú</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {logs.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {loading
                    ? "Đang tải nhật ký kho..."
                    : "Chưa có bản ghi biến động tồn kho nào."}
                </td>
              </tr>
            ) : (
              logs.map((log) => {
                const meta = INVENTORY_CHANGE_META[log.changeType];
                const isPositive = log.quantityChange > 0;

                return (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {log.product.name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {log.product.sku}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {log.changeType}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-bold ${
                        isPositive ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {isPositive ? `+${log.quantityChange}` : log.quantityChange}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-slate-700">
                      {log.stockBefore} →{" "}
                      <span className="font-bold text-slate-900">
                        {log.stockAfter}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {log.order ? log.order.orderCode : "—"}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-slate-600">
                      {log.note ?? "—"}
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
