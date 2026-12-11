export type UserRoleType = "CUSTOMER" | "ADMIN";

export interface PublicUserDto {
  id: string;
  email: string;
  name: string;
  role: UserRoleType;
  createdAt: string | Date;
}

export type OrderStatusType =
  | "PENDING"
  | "CONFIRMED"
  | "SHIPPING"
  | "COMPLETED"
  | "CANCELLED";

export type InventoryChangeTypeValue =
  | "RESERVE"
  | "RESTOCK_ON_CANCEL"
  | "IMPORT_STOCK";

export interface ProductDto {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  version: number;
  isActive: boolean;
  updatedAt: string;
}

export interface OrderItemDto {
  id: string;
  orderId: string;
  productId: string;
  productNameSnapshot: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDto {
  id: string;
  orderCode: string;
  idempotencyKey: string;
  paymentIdempotencyKey: string | null;
  status: OrderStatusType;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note: string | null;
  totalAmount: number;
  expiresAt: string;
  confirmedAt: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
}

export interface InventoryLogDto {
  id: string;
  productId: string;
  orderId: string | null;
  changeType: InventoryChangeTypeValue;
  quantityChange: number;
  stockBefore: number;
  stockAfter: number;
  note: string | null;
  createdAt: string;
  product: {
    id: string;
    sku: string;
    name: string;
  };
  order: {
    id: string;
    orderCode: string;
    status: OrderStatusType;
  } | null;
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: {
      issues?: Array<{ path: string; message: string }>;
      [key: string]: unknown;
    };
  };
}

export const ORDER_STATUS_META: Record<
  OrderStatusType,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "Chờ thanh toán (Giữ chỗ)",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  CONFIRMED: {
    label: "Đã xác nhận thanh toán",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
  },
  SHIPPING: {
    label: "Đang giao hàng",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  COMPLETED: {
    label: "Hoàn tất",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CANCELLED: {
    label: "Đã hủy (Đã hoàn kho)",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

export const INVENTORY_CHANGE_META: Record<
  InventoryChangeTypeValue,
  { label: string; badgeClass: string }
> = {
  RESERVE: {
    label: "Giữ chỗ đơn hàng",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  RESTOCK_ON_CANCEL: {
    label: "Hoàn kho do hủy đơn",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  IMPORT_STOCK: {
    label: "Nhập kho",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
};

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(iso));
}

export async function parseApiError(
  response: Response,
  fallbackMessage: string,
): Promise<{ code: string; message: string; issues?: Array<{ path: string; message: string }> }> {
  try {
    const data = (await response.json()) as ApiErrorPayload;
    if (data?.error) {
      return {
        code: data.error.code ?? "UNKNOWN_ERROR",
        message: data.error.message ?? fallbackMessage,
        issues: data.error.details?.issues,
      };
    }
  } catch {
    // Ignore non-JSON error payloads
  }
  return { code: "UNKNOWN_ERROR", message: fallbackMessage };
}
