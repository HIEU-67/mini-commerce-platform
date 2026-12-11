"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, PackagePlus, X } from "lucide-react";
import type { ProductDto } from "@/lib/types/commerce";

interface RestockModalProps {
  product: ProductDto | null;
  onClose: () => void;
  onConfirmRestock: (
    productId: string,
    quantity: number,
    note?: string,
  ) => Promise<void>;
}

export function RestockModal({
  product,
  onClose,
  onConfirmRestock,
}: RestockModalProps) {
  const [quantity, setQuantity] = useState("10");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!product) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || submitting) return;

    const parsedQty = Number.parseInt(quantity, 10);
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setErrorMsg("Số lượng nhập kho phải là số nguyên dương (>= 1).");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onConfirmRestock(
        product.id,
        parsedQty,
        note.trim() ? note.trim() : undefined,
      );
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : "Không thể nhập thêm kho.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <PackagePlus className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Nhập thêm tồn kho
              </h3>
              <p className="text-xs text-slate-500">
                {product.sku} — {product.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            Tồn kho hiện tại:{" "}
            <span className="font-bold text-slate-900">{product.stock}</span>{" "}
            (Version: <span className="font-mono">{product.version}</span>)
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Số lượng nhập thêm <span className="text-rose-600">*</span>
            </label>
            <input
              type="number"
              min={1}
              max={100000}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Ghi chú nhập kho (tùy chọn)
            </label>
            <input
              type="text"
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập lô hàng tháng 12..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Xác nhận nhập kho
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
