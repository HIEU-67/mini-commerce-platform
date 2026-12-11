"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { parseApiError, type OrderDto, type ProductDto } from "@/lib/types/commerce";
import { Step1ProductSelect } from "./Step1ProductSelect";
import { Step2ShippingReserve } from "./Step2ShippingReserve";
import { Step3PaymentConfirm } from "./Step3PaymentConfirm";

const STEPS = [
  { id: 1, title: "Chọn sản phẩm", subtitle: "Kiểm tra tồn kho thực tế" },
  { id: 2, title: "Giao hàng & Giữ chỗ", subtitle: "Tạo đơn PENDING nguyên tử" },
  { id: 3, title: "Thanh toán / Hủy đơn", subtitle: "Xác nhận hoặc hoàn kho" },
] as const;

function createClientUuid(): string {
  return crypto.randomUUID();
}

export function CheckoutStepper() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createClientUuid(),
  );
  const [paymentIdempotencyKey, setPaymentIdempotencyKey] = useState<string>(() =>
    createClientUuid(),
  );
  const [activeOrder, setActiveOrder] = useState<OrderDto | null>(null);
  const [idempotentReplay, setIdempotentReplay] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    setProductsError(null);
    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      if (!response.ok) {
        const parsed = await parseApiError(
          response,
          "Không thể tải danh sách sản phẩm.",
        );
        setProductsError(parsed.message);
        return;
      }
      const data = (await response.json()) as { products: ProductDto[] };
      setProducts(data.products);
    } catch {
      setProductsError("Không thể kết nối máy chủ để tải tồn kho.");
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const selectedItems = useMemo(
    () =>
      products
        .map((product) => ({
          product,
          quantity: cart[product.id] ?? 0,
        }))
        .filter((entry) => entry.quantity > 0),
    [products, cart],
  );

  function handleUpdateQuantity(productId: string, quantity: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (quantity <= 0) {
        delete next[productId];
      } else {
        next[productId] = quantity;
      }
      return next;
    });
    // Regenerate idempotencyKey whenever cart items change so a modified cart is treated as a fresh intent
    setIdempotencyKey(createClientUuid());
  }

  function handleBackToStep1(refreshStock = false) {
    setStep(1);
    if (refreshStock) {
      setIdempotencyKey(createClientUuid());
      void fetchProducts();
    }
  }

  function handleOrderReserved(order: OrderDto, replay: boolean) {
    setActiveOrder(order);
    setIdempotentReplay(replay);
    setPaymentIdempotencyKey(createClientUuid());
    setStep(3);
    void fetchProducts();
  }

  function handleOrderUpdated(order: OrderDto) {
    setActiveOrder(order);
    void fetchProducts();
  }

  function handleStartNewOrder() {
    setCart({});
    setActiveOrder(null);
    setIdempotentReplay(false);
    setIdempotencyKey(createClientUuid());
    setPaymentIdempotencyKey(createClientUuid());
    setStep(1);
    void fetchProducts();
  }

  return (
    <div className="space-y-8">
      <ol className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-3">
        {STEPS.map((item) => {
          const isCompleted = step > item.id;
          const isCurrent = step === item.id;

          return (
            <li
              key={item.id}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                isCurrent ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCompleted
                    ? "bg-emerald-600 text-white"
                    : isCurrent
                      ? "bg-white text-slate-900"
                      : "bg-slate-200 text-slate-700"
                }`}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : item.id}
              </span>
              <div>
                <p
                  className={`text-sm font-semibold ${
                    isCurrent ? "text-white" : "text-slate-900"
                  }`}
                >
                  {item.title}
                </p>
                <p
                  className={`text-xs ${
                    isCurrent ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {item.subtitle}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <Step1ProductSelect
          products={products}
          loading={loadingProducts}
          error={productsError}
          cart={cart}
          onUpdateQuantity={handleUpdateQuantity}
          onRefresh={() => void fetchProducts()}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && (
        <Step2ShippingReserve
          selectedItems={selectedItems}
          idempotencyKey={idempotencyKey}
          onBackToStep1={handleBackToStep1}
          onOrderReserved={handleOrderReserved}
        />
      )}

      {step === 3 && activeOrder && (
        <Step3PaymentConfirm
          order={activeOrder}
          paymentIdempotencyKey={paymentIdempotencyKey}
          initialReplay={idempotentReplay}
          onOrderUpdated={handleOrderUpdated}
          onStartNewOrder={handleStartNewOrder}
        />
      )}
    </div>
  );
}
