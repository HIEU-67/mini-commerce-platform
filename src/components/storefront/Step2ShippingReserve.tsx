"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, ArrowLeft, KeyRound, Lock, Loader2 } from "lucide-react";
import {
  formatVnd,
  parseApiError,
  type OrderDto,
  type ProductDto,
} from "@/lib/types/commerce";

interface SelectedItem {
  product: ProductDto;
  quantity: number;
}

interface Step2ShippingReserveProps {
  selectedItems: SelectedItem[];
  idempotencyKey: string;
  onBackToStep1: (refreshStock?: boolean) => void;
  onOrderReserved: (order: OrderDto, idempotentReplay: boolean) => void;
}

export function Step2ShippingReserve({
  selectedItems,
  idempotencyKey,
  onBackToStep1,
  onOrderReserved,
}: Step2ShippingReserveProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [note, setNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<{
    code: string;
    message: string;
    issues?: Array<{ path: string; message: string }>;
  } | null>(null);

  const estimatedTotal = selectedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setErrorState(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          customerName,
          customerPhone,
          shippingAddress,
          note: note.trim() ? note.trim() : undefined,
          items: selectedItems.map((entry) => ({
            productId: entry.product.id,
            quantity: entry.quantity,
          })),
        }),
      });

      if (!response.ok) {
        const parsedError = await parseApiError(
          response,
          "Không thể tạo đơn giữ chỗ. Vui lòng kiểm tra lại.",
        );
        setErrorState(parsedError);
        return;
      }

      const data = (await response.json()) as {
        order: OrderDto;
        idempotentReplay?: boolean;
      };
      onOrderReserved(data.order, Boolean(data.idempotentReplay));
    } catch {
      setErrorState({
        code: "NETWORK_ERROR",
        message: "Lỗi kết nối tới server. Bạn có thể bấm gửi lại (cùng idempotencyKey sẽ không tạo trùng đơn).",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Bước 2: Thông tin nhận hàng &amp; Giữ chỗ tồn kho
              </h2>
              <p className="text-sm text-slate-500">
                Hệ thống sẽ khóa dòng sản phẩm trong PostgreSQL, trừ tồn kho tạm thời và tạo đơn trạng thái PENDING.
              </p>
            </div>
            <span
              title={idempotencyKey}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-600"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Key: {idempotencyKey.slice(0, 8)}...
            </span>
          </div>

          {errorState && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1.5">
                  <p className="font-semibold">
                    [{errorState.code}] {errorState.message}
                  </p>
                  {errorState.issues && errorState.issues.length > 0 && (
                    <ul className="list-disc pl-5 text-xs">
                      {errorState.issues.map((issue, idx) => (
                        <li key={idx}>
                          {issue.path ? `${issue.path}: ` : ""}
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  {errorState.code === "OUT_OF_STOCK" && (
                    <button
                      type="button"
                      onClick={() => onBackToStep1(true)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Quay lại Bước 1 &amp; cập nhật tồn kho
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Họ tên người nhận <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Số điện thoại <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  required
                  minLength={8}
                  maxLength={20}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0901234567"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Địa chỉ giao hàng <span className="text-rose-600">*</span>
              </label>
              <textarea
                required
                minLength={5}
                maxLength={500}
                rows={2}
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Ghi chú đơn hàng (tùy chọn)
              </label>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Giao giờ hành chính..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => onBackToStep1(false)}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Quay lại chọn hàng
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang khóa kho &amp; tạo đơn...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Đặt hàng &amp; Giữ chỗ
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-base font-semibold text-slate-900">
          Tóm tắt giỏ hàng
        </h3>
        <ul className="mt-4 divide-y divide-slate-100 text-sm">
          {selectedItems.map(({ product, quantity }) => (
            <li key={product.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <p className="font-medium text-slate-900">{product.name}</p>
                <p className="text-xs text-slate-500">
                  {formatVnd(product.price)} × {quantity}
                </p>
              </div>
              <p className="font-semibold text-slate-900">
                {formatVnd(product.price * quantity)}
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-4 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between text-base font-bold text-slate-900">
            <span>Tổng ước tính</span>
            <span>{formatVnd(estimatedTotal)}</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Zero-Trust: Tổng tiền chính thức sẽ được Backend truy vấn lại từ bảng <code>products</code> trong Database Transaction.
          </p>
        </div>
      </aside>
    </div>
  );
}
