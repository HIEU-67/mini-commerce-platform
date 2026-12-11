import { CheckoutStepper } from "@/components/storefront/CheckoutStepper";

export default function StorefrontPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Cửa hàng &amp; Đặt hàng Đa bước
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Quy trình 3 bước giữ chỗ tồn kho nguyên tử, tính giá Zero-Trust trên server và xác nhận thanh toán lũy đẳng.
        </p>
      </div>

      <CheckoutStepper />
    </div>
  );
}
