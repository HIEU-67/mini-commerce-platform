"use client";

import { AlertTriangle, ArrowRight, Minus, Package, Plus, RefreshCw } from "lucide-react";
import { formatVnd, type ProductDto } from "@/lib/types/commerce";

interface Step1ProductSelectProps {
  products: ProductDto[];
  loading: boolean;
  error: string | null;
  cart: Record<string, number>;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRefresh: () => void;
  onNext: () => void;
}

export function Step1ProductSelect({
  products,
  loading,
  error,
  cart,
  onUpdateQuantity,
  onRefresh,
  onNext,
}: Step1ProductSelectProps) {
  const selectedEntries = products
    .map((product) => ({
      product,
      quantity: cart[product.id] ?? 0,
    }))
    .filter((entry) => entry.quantity > 0);

  const totalItems = selectedEntries.reduce((sum, item) => sum + item.quantity, 0);
  const estimatedSubtotal = selectedEntries.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  const hasStockConflict = selectedEntries.some(
    (entry) => entry.quantity > entry.product.stock || entry.product.stock === 0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Bước 1: Chọn sản phẩm &amp; số lượng
          </h2>
          <p className="text-sm text-slate-500">
            Tồn kho khả dụng được đọc trực tiếp từ PostgreSQL tại thời điểm tải trang.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Làm mới tồn kho
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {hasStockConflict && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Một số sản phẩm trong giỏ có số lượng vượt quá tồn kho hiện tại. Vui lòng điều chỉnh trước khi tiếp tục.
          </span>
        </div>
      )}

      {loading && products.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Chưa có sản phẩm nào đang mở bán.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const qty = cart[product.id] ?? 0;
            const isOutOfStock = product.stock <= 0;
            const isLowStock = product.stock > 0 && product.stock <= 3;

            return (
              <div
                key={product.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-xs transition-shadow ${
                  qty > 0
                    ? "border-slate-900 ring-1 ring-slate-900"
                    : "border-slate-200 hover:shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                      <Package className="h-3 w-3" />
                      {product.sku}
                    </span>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        isOutOfStock
                          ? "border-rose-200 bg-rose-100 text-rose-800"
                          : isLowStock
                            ? "border-amber-200 bg-amber-100 text-amber-800"
                            : "border-emerald-200 bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {isOutOfStock
                        ? "Hết hàng (0)"
                        : isLowStock
                          ? `Sắp hết: còn ${product.stock}`
                          : `Tồn kho: ${product.stock}`}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    {product.name}
                  </h3>
                  {product.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {product.description}
                    </p>
                  )}
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-bold text-slate-900">
                      {formatVnd(product.price)}
                    </p>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Giảm số lượng ${product.name}`}
                        onClick={() => onUpdateQuantity(product.id, Math.max(0, qty - 1))}
                        disabled={qty <= 0}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>

                      <input
                        type="number"
                        min={0}
                        max={product.stock}
                        value={qty}
                        disabled={isOutOfStock}
                        onChange={(e) => {
                          const parsed = Number.parseInt(e.target.value, 10);
                          if (Number.isNaN(parsed)) {
                            onUpdateQuantity(product.id, 0);
                            return;
                          }
                          onUpdateQuantity(
                            product.id,
                            Math.max(0, Math.min(product.stock, parsed)),
                          );
                        }}
                        className="h-8 w-12 rounded-lg border border-slate-300 text-center text-sm font-medium text-slate-900 disabled:bg-slate-100"
                      />

                      <button
                        type="button"
                        aria-label={`Tăng số lượng ${product.name}`}
                        onClick={() =>
                          onUpdateQuantity(
                            product.id,
                            Math.min(product.stock, qty + 1),
                          )
                        }
                        disabled={isOutOfStock || qty >= product.stock}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {qty > product.stock && (
                    <p className="mt-2 text-xs font-medium text-rose-600">
                      Số lượng đã chọn ({qty}) vượt quá tồn kho hiện tại ({product.stock}).
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-md">
        <div className="text-sm">
          <p className="text-slate-500">
            Đã chọn <span className="font-semibold text-slate-900">{totalItems}</span> sản phẩm ({selectedEntries.length} mặt hàng)
          </p>
          <p className="text-base font-bold text-slate-900">
            Tạm tính: {formatVnd(estimatedSubtotal)}
          </p>
        </div>

        <button
          type="button"
          onClick={onNext}
          disabled={totalItems === 0 || hasStockConflict}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Tiếp tục nhập thông tin
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
