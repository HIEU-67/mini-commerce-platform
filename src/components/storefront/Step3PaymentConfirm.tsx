"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  ORDER_STATUS_META,
  formatDateTime,
  formatVnd,
  parseApiError,
  type OrderDto,
} from "@/lib/types/commerce";

interface Step3PaymentConfirmProps {
  order: OrderDto;
  paymentIdempotencyKey: string;
  initialReplay: boolean;
  onOrderUpdated: (order: OrderDto) => void;
  onStartNewOrder: () => void;
}

function formatRemainingMs(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function Step3PaymentConfirm({
  order,
  paymentIdempotencyKey,
  initialReplay,
  onOrderUpdated,
  onStartNewOrder,
}: Step3PaymentConfirmProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, new Date(order.expiresAt).getTime() - Date.now()),
  );
  const [actionLoading, setActionLoading] = useState<"confirm" | "cancel" | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(
    initialReplay
      ? "Đã phát hiện idempotencyKey trùng khớp: hệ thống trả lại đơn đã giữ chỗ trước đó mà không trừ kho lại."
      : null,
  );

  useEffect(() => {
    if (order.status !== "PENDING") return;

    const update = () => {
      setRemainingMs(
        Math.max(0, new Date(order.expiresAt).getTime() - Date.now()),
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [order.expiresAt, order.status]);

  const statusMeta = ORDER_STATUS_META[order.status];
  const isExpired = order.status === "PENDING" && remainingMs <= 0;

  async function handleConfirmPayment() {
    if (actionLoading) return;
    setActionLoading("confirm");
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const response = await fetch(`/api/orders/${order.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentIdempotencyKey }),
      });

      if (!response.ok) {
        const parsed = await parseApiError(
          response,
          "Không thể xác nhận thanh toán.",
        );
        setErrorMsg(`[${parsed.code}] ${parsed.message}`);
        return;
      }

      const data = (await response.json()) as {
        order: OrderDto;
        idempotentReplay?: boolean;
      };
      onOrderUpdated(data.order);
      setInfoMsg(
        data.idempotentReplay
          ? "Thanh toán đã được xác nhận trước đó (idempotent replay)."
          : "Xác nhận thanh toán thành công! Đơn hàng đã chuyển sang trạng thái CONFIRMED.",
      );
    } catch {
      setErrorMsg("Lỗi kết nối khi xác nhận thanh toán.");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancelOrder() {
    if (actionLoading) return;
    setActionLoading("cancel");
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const response = await fetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Khách hủy tại bước thanh toán" }),
      });

      if (!response.ok) {
        const parsed = await parseApiError(response, "Không thể hủy đơn hàng.");
        setErrorMsg(`[${parsed.code}] ${parsed.message}`);
        return;
      }

      const data = (await response.json()) as { order: OrderDto };
      onOrderUpdated(data.order);
      setInfoMsg(
        "Đơn hàng đã hủy và toàn bộ số lượng sản phẩm đã được hoàn trả lại vào tồn kho (RESTOCK_ON_CANCEL).",
      );
    } catch {
      setErrorMsg("Lỗi kết nối khi hủy đơn hàng.");
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Mã đơn hàng
            </p>
            <h2 className="mt-0.5 font-mono text-xl font-bold text-slate-900">
              {order.orderCode}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Tạo lúc: {formatDateTime(order.createdAt)}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>

            {order.status === "PENDING" && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  isExpired ? "text-rose-600" : "text-amber-700"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {isExpired
                  ? "Đã quá hạn giữ chỗ"
                  : `Giữ chỗ còn lại: ${formatRemainingMs(remainingMs)}`}
              </span>
            )}
          </div>
        </div>

        {infoMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{infoMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Người nhận</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {order.customerName} — {order.customerPhone}
            </p>
            <p className="mt-1 text-slate-600">{order.shippingAddress}</p>
            {order.note && (
              <p className="mt-1 text-xs text-slate-500">Ghi chú: {order.note}</p>
            )}
          </div>
          <div className="space-y-1 text-xs text-slate-600">
            <p>
              <span className="font-medium text-slate-700">Hạn giữ chỗ:</span>{" "}
              {formatDateTime(order.expiresAt)}
            </p>
            <p>
              <span className="font-medium text-slate-700">Xác nhận thanh toán:</span>{" "}
              {formatDateTime(order.confirmedAt)}
            </p>
            <p>
              <span className="font-medium text-slate-700">Hủy đơn:</span>{" "}
              {formatDateTime(order.cancelledAt)}
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              Payment Key: {paymentIdempotencyKey.slice(0, 12)}...
            </p>
          </div>
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Chi tiết sản phẩm (Ảnh chụp giá tại thời điểm đặt)
          </h3>
          <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Sản phẩm</th>
                  <th className="px-4 py-2.5 text-right">Đơn giá</th>
                  <th className="px-4 py-2.5 text-right">SL</th>
                  <th className="px-4 py-2.5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.productNameSnapshot}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatVnd(item.unitPrice)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-900">
                      {item.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatVnd(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-right">
                    Tổng thanh toán
                  </td>
                  <td className="px-4 py-3 text-right text-base">
                    {formatVnd(order.totalAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          {order.status === "PENDING" ? (
            <>
              <button
                type="button"
                onClick={handleCancelOrder}
                disabled={actionLoading !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                {actionLoading === "cancel" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Hủy đơn &amp; Hoàn kho
              </button>

              <button
                type="button"
                onClick={handleConfirmPayment}
                disabled={actionLoading !== null || isExpired}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {actionLoading === "confirm" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                Xác nhận thanh toán (Giả lập)
              </button>
            </>
          ) : (
            <>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ShieldCheck className="h-4 w-4" />
                Xem trên Admin Dashboard
              </Link>

              <button
                type="button"
                onClick={onStartNewOrder}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
                Tạo đơn hàng mới
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
