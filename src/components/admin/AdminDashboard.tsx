"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  History,
  KeyRound,
  Package,
  PackagePlus,
  RefreshCw,
} from "lucide-react";
import {
  formatDateTime,
  formatVnd,
  parseApiError,
  type InventoryLogDto,
  type OrderDto,
  type OrderStatusType,
  type ProductDto,
} from "@/lib/types/commerce";
import { InventoryLogsTable } from "./InventoryLogsTable";
import { OrdersTable } from "./OrdersTable";
import { RestockModal } from "./RestockModal";

type AdminTab = "orders" | "inventory" | "logs";

const ADMIN_SECRET_STORAGE_KEY = "mini_commerce_admin_secret";

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");
  const [adminSecret, setAdminSecret] = useState("");
  const [secretLoaded, setSecretLoaded] = useState(false);

  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<OrderStatusType | "ALL">(
    "ALL",
  );

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [restockTarget, setRestockTarget] = useState<ProductDto | null>(null);

  const [logs, setLogs] = useState<InventoryLogDto[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logProductFilter, setLogProductFilter] = useState("");

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(ADMIN_SECRET_STORAGE_KEY);
      if (saved) {
        setAdminSecret(saved);
      }
    } catch {
      // Ignore storage access failures
    } finally {
      setSecretLoaded(true);
    }
  }, []);

  const buildAdminHeaders = useCallback(
    (withJson = false): Record<string, string> => {
      const headers: Record<string, string> = {};
      if (withJson) {
        headers["Content-Type"] = "application/json";
      }
      if (adminSecret.trim()) {
        headers["x-admin-secret"] = adminSecret.trim();
      }
      return headers;
    },
    [adminSecret],
  );

  const fetchProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      if (!response.ok) {
        const parsed = await parseApiError(
          response,
          "Không thể tải danh sách sản phẩm.",
        );
        setErrorBanner(`[${parsed.code}] ${parsed.message}`);
        return;
      }
      const data = (await response.json()) as { products: ProductDto[] };
      setProducts(data.products);
    } catch {
      setErrorBanner("Lỗi kết nối khi tải danh sách sản phẩm.");
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!secretLoaded) return;
    setOrdersLoading(true);
    try {
      const query =
        statusFilter === "ALL" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
      const response = await fetch(`/api/admin/orders${query}`, {
        cache: "no-store",
        headers: buildAdminHeaders(false),
      });
      if (!response.ok) {
        const parsed = await parseApiError(
          response,
          "Không thể tải danh sách đơn hàng.",
        );
        setErrorBanner(`[${parsed.code}] ${parsed.message}`);
        return;
      }
      const data = (await response.json()) as { orders: OrderDto[] };
      setOrders(data.orders);
    } catch {
      setErrorBanner("Lỗi kết nối khi tải danh sách đơn hàng.");
    } finally {
      setOrdersLoading(false);
    }
  }, [buildAdminHeaders, secretLoaded, statusFilter]);

  const fetchLogs = useCallback(async () => {
    if (!secretLoaded) return;
    setLogsLoading(true);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (logProductFilter) {
        params.set("productId", logProductFilter);
      }
      const response = await fetch(
        `/api/admin/inventory-logs?${params.toString()}`,
        {
          cache: "no-store",
          headers: buildAdminHeaders(false),
        },
      );
      if (!response.ok) {
        const parsed = await parseApiError(
          response,
          "Không thể tải nhật ký tồn kho.",
        );
        setErrorBanner(`[${parsed.code}] ${parsed.message}`);
        return;
      }
      const data = (await response.json()) as { logs: InventoryLogDto[] };
      setLogs(data.logs);
    } catch {
      setErrorBanner("Lỗi kết nối khi tải nhật ký kho.");
    } finally {
      setLogsLoading(false);
    }
  }, [buildAdminHeaders, logProductFilter, secretLoaded]);

  useEffect(() => {
    if (!secretLoaded) return;
    void fetchProducts();
    void fetchOrders();
    void fetchLogs();
  }, [fetchLogs, fetchOrders, fetchProducts, secretLoaded]);

  function handleAdminSecretChange(value: string) {
    setAdminSecret(value);
    try {
      if (value.trim()) {
        sessionStorage.setItem(ADMIN_SECRET_STORAGE_KEY, value.trim());
      } else {
        sessionStorage.removeItem(ADMIN_SECRET_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  async function refreshAll() {
    setErrorBanner(null);
    await Promise.all([fetchOrders(), fetchProducts(), fetchLogs()]);
  }

  async function handleOrderAction(
    orderId: string,
    action: "ship" | "complete" | "cancel",
  ) {
    setErrorBanner(null);
    setSuccessBanner(null);

    const response = await fetch(`/api/admin/orders/${orderId}/${action}`, {
      method: "POST",
      headers: buildAdminHeaders(action === "cancel"),
      ...(action === "cancel"
        ? { body: JSON.stringify({ reason: "Admin hủy đơn từ Dashboard" }) }
        : {}),
    });

    if (!response.ok) {
      const parsed = await parseApiError(
        response,
        `Không thể thực hiện thao tác ${action}.`,
      );
      setErrorBanner(`[${parsed.code}] ${parsed.message}`);
      return;
    }

    const data = (await response.json()) as { order: OrderDto };
    setSuccessBanner(
      `Đơn ${data.order.orderCode} đã chuyển sang trạng thái ${data.order.status}.`,
    );
    await refreshAll();
  }

  async function handleReleaseExpired() {
    setErrorBanner(null);
    setSuccessBanner(null);

    const response = await fetch("/api/admin/orders/release-expired", {
      method: "POST",
      headers: buildAdminHeaders(false),
    });

    if (!response.ok) {
      const parsed = await parseApiError(
        response,
        "Không thể nhả các đơn PENDING quá hạn.",
      );
      setErrorBanner(`[${parsed.code}] ${parsed.message}`);
      return;
    }

    const data = (await response.json()) as { releasedCount: number };
    setSuccessBanner(
      data.releasedCount > 0
        ? `Đã hủy & hoàn kho ${data.releasedCount} đơn PENDING quá hạn.`
        : "Không có đơn PENDING nào quá hạn tại thời điểm hiện tại.",
    );
    await refreshAll();
  }

  async function handleConfirmRestock(
    productId: string,
    quantity: number,
    note?: string,
  ) {
    setErrorBanner(null);
    setSuccessBanner(null);

    const response = await fetch(`/api/admin/products/${productId}/restock`, {
      method: "POST",
      headers: buildAdminHeaders(true),
      body: JSON.stringify({ quantity, note }),
    });

    if (!response.ok) {
      const parsed = await parseApiError(response, "Không thể nhập thêm kho.");
      throw new Error(`[${parsed.code}] ${parsed.message}`);
    }

    const data = (await response.json()) as { product: ProductDto };
    setSuccessBanner(
      `Đã nhập thêm ${quantity} đơn vị cho "${data.product.name}" (tồn mới: ${data.product.stock}).`,
    );
    await refreshAll();
  }

  const pendingCount = orders.filter((o) => o.status === "PENDING").length;
  const confirmedCount = orders.filter((o) => o.status === "CONFIRMED").length;
  const outOfStockCount = products.filter((p) => p.stock <= 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Admin Dashboard — Quản trị Đơn hàng &amp; Tồn kho
          </h1>
          <p className="text-xs text-slate-500">
            Theo dõi trạng thái đơn theo State Machine, nhập kho nguyên tử và tra cứu kiểm toán inventory_logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <KeyRound className="h-3.5 w-3.5 text-slate-500" />
            <input
              type="password"
              value={adminSecret}
              onChange={(e) => handleAdminSecretChange(e.target.value)}
              placeholder="x-admin-secret (tùy chọn)"
              className="w-44 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tải lại toàn bộ
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Đơn đang hiển thị</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{orders.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-amber-700">Đơn giữ chỗ (PENDING)</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{pendingCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-blue-700">Chờ giao (CONFIRMED)</p>
          <p className="mt-1 text-2xl font-bold text-blue-700">{confirmedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-rose-700">Sản phẩm hết hàng</p>
          <p className="mt-1 text-2xl font-bold text-rose-700">{outOfStockCount}</p>
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {successBanner && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("orders")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "orders"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Quản lý Đơn hàng ({orders.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("inventory")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "inventory"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Package className="h-4 w-4" />
          Tồn kho &amp; Nhập hàng ({products.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "logs"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <History className="h-4 w-4" />
          Nhật ký Kho ({logs.length})
        </button>
      </div>

      {activeTab === "orders" && (
        <OrdersTable
          orders={orders}
          loading={ordersLoading}
          statusFilter={statusFilter}
          onFilterChange={setStatusFilter}
          onRefresh={() => void fetchOrders()}
          onReleaseExpired={handleReleaseExpired}
          onOrderAction={handleOrderAction}
        />
      )}

      {activeTab === "inventory" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Tên sản phẩm</th>
                <th className="px-4 py-3 text-right">Đơn giá gốc</th>
                <th className="px-4 py-3 text-right">Tồn kho</th>
                <th className="px-4 py-3 text-right">Version</th>
                <th className="px-4 py-3">Cập nhật gần nhất</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    {productsLoading ? "Đang tải sản phẩm..." : "Chưa có sản phẩm."}
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {product.sku}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {product.name}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {formatVnd(product.price)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          product.stock <= 0
                            ? "border-rose-200 bg-rose-100 text-rose-800"
                            : product.stock <= 3
                              ? "border-amber-200 bg-amber-100 text-amber-800"
                              : "border-emerald-200 bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {product.stock}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                      v{product.version}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(product.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setRestockTarget(product)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        Nhập kho
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "logs" && (
        <InventoryLogsTable
          logs={logs}
          products={products}
          loading={logsLoading}
          selectedProductId={logProductFilter}
          onProductFilterChange={setLogProductFilter}
          onRefresh={() => void fetchLogs()}
        />
      )}

      {restockTarget && (
        <RestockModal
          key={restockTarget.id}
          product={restockTarget}
          onClose={() => setRestockTarget(null)}
          onConfirmRestock={handleConfirmRestock}
        />
      )}
    </div>
  );
}
