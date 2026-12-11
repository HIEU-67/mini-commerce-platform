import crypto from "node:crypto";
import { InventoryChangeType, OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import { assertValidOrderTransition } from "@/lib/state-machine/order-state";
import type { CreateOrderInput } from "@/lib/validators/order.schema";

interface NormalizedOrderItem {
  productId: string;
  quantity: number;
}

interface LockedProductRow {
  id: string;
  name: string;
  price: number;
  stock: number;
  isActive: boolean;
}

interface LockedOrderRow {
  id: string;
  orderCode: string;
  status: OrderStatus;
  paymentIdempotencyKey: string | null;
  expiresAt: Date;
}

function getReservationTtlMinutes(): number {
  const raw = Number(process.env.ORDER_RESERVATION_TTL_MINUTES ?? "15");
  if (!Number.isFinite(raw) || raw <= 0) {
    return 15;
  }
  return Math.floor(raw);
}

function generateOrderCode(): string {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
}

/**
 * Merges duplicate product lines and sorts deterministically by productId
 * to prevent row-lock deadlocks across concurrent multi-item transactions.
 */
function normalizeItems(
  items: CreateOrderInput["items"],
): NormalizedOrderItem[] {
  const quantityByProduct = new Map<string, number>();

  for (const item of items) {
    const current = quantityByProduct.get(item.productId) ?? 0;
    quantityByProduct.set(item.productId, current + item.quantity);
  }

  return Array.from(quantityByProduct.entries())
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((a, b) => a.productId.localeCompare(b.productId));
}

function computePayloadHash(
  input: CreateOrderInput,
  normalizedItems: NormalizedOrderItem[],
): string {
  const canonical = JSON.stringify({
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    shippingAddress: input.shippingAddress,
    note: input.note ?? null,
    items: normalizedItems,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Creates a PENDING order, atomically reserving stock with FOR UPDATE + conditional UPDATE
 * and computing all item prices and totalAmount strictly from database records.
 */
export async function createOrder(
  input: CreateOrderInput,
  userId?: string | null,
) {
  const normalizedItems = normalizeItems(input.items);
  const payloadHash = computePayloadHash(input, normalizedItems);

  const existingOrder = await prisma.order.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { items: true },
  });

  if (existingOrder) {
    if (existingOrder.requestPayloadHash !== payloadHash) {
      throw new AppError(
        "IDEMPOTENCY_CONFLICT",
        409,
        "idempotencyKey đã được sử dụng cho một nội dung đơn hàng khác.",
      );
    }
    return { order: existingOrder, idempotentReplay: true };
  }

  try {
    const createdOrder = await prisma.$transaction(async (tx) => {
      const preparedItems: {
        productId: string;
        productNameSnapshot: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        stockBefore: number;
        stockAfter: number;
      }[] = [];

      let totalAmount = 0;

      for (const item of normalizedItems) {
        const lockedRows = await tx.$queryRaw<LockedProductRow[]>`
          SELECT id::text AS id, name, price, stock, is_active AS "isActive"
          FROM products
          WHERE id = ${item.productId}::uuid
          FOR UPDATE
        `;

        const product = lockedRows[0];
        if (!product || !product.isActive) {
          throw new AppError(
            "NOT_FOUND",
            404,
            "Sản phẩm không tồn tại hoặc đã ngừng kinh doanh.",
            { productId: item.productId },
          );
        }

        const updatedRows = await tx.$queryRaw<{ stock: number }[]>`
          UPDATE products
          SET stock = stock - ${item.quantity},
              version = version + 1,
              updated_at = NOW()
          WHERE id = ${item.productId}::uuid
            AND is_active = TRUE
            AND stock >= ${item.quantity}
          RETURNING stock
        `;

        if (updatedRows.length === 0) {
          throw new AppError(
            "OUT_OF_STOCK",
            409,
            `Sản phẩm "${product.name}" không đủ tồn kho (còn ${product.stock}).`,
            {
              productId: product.id,
              productName: product.name,
              availableStock: product.stock,
              requestedQuantity: item.quantity,
            },
          );
        }

        const stockAfter = updatedRows[0].stock;
        const lineTotal = product.price * item.quantity;
        totalAmount += lineTotal;

        preparedItems.push({
          productId: product.id,
          productNameSnapshot: product.name,
          unitPrice: product.price,
          quantity: item.quantity,
          lineTotal,
          stockBefore: product.stock,
          stockAfter,
        });
      }

      const ttlMinutes = getReservationTtlMinutes();
      const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);

      const order = await tx.order.create({
        data: {
          orderCode: generateOrderCode(),
          userId: userId ?? null,
          idempotencyKey: input.idempotencyKey,
          requestPayloadHash: payloadHash,
          status: OrderStatus.PENDING,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          shippingAddress: input.shippingAddress,
          note: input.note ?? null,
          totalAmount,
          expiresAt,
          items: {
            create: preparedItems.map((item) => ({
              productId: item.productId,
              productNameSnapshot: item.productNameSnapshot,
              unitPrice: item.unitPrice,
              quantity: item.quantity,
              lineTotal: item.lineTotal,
            })),
          },
        },
        include: { items: true },
      });

      await tx.inventoryLog.createMany({
        data: preparedItems.map((item) => ({
          productId: item.productId,
          orderId: order.id,
          changeType: InventoryChangeType.RESERVE,
          quantityChange: -item.quantity,
          stockBefore: item.stockBefore,
          stockAfter: item.stockAfter,
          note: `Reserve stock for order ${order.orderCode}`,
        })),
      });

      return order;
    });

    return { order: createdOrder, idempotentReplay: false };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const racedOrder = await prisma.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { items: true },
      });

      if (racedOrder) {
        if (racedOrder.requestPayloadHash !== payloadHash) {
          throw new AppError(
            "IDEMPOTENCY_CONFLICT",
            409,
            "idempotencyKey đã được sử dụng cho một nội dung đơn hàng khác.",
          );
        }
        return { order: racedOrder, idempotentReplay: true };
      }
    }
    throw error;
  }
}

/**
 * Transitions a PENDING order to CONFIRMED idempotently via paymentIdempotencyKey.
 */
export async function confirmOrderPayment(
  orderId: string,
  paymentIdempotencyKey: string,
) {
  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<LockedOrderRow[]>`
      SELECT
        id::text AS id,
        order_code AS "orderCode",
        status,
        payment_idempotency_key AS "paymentIdempotencyKey",
        expires_at AS "expiresAt"
      FROM orders
      WHERE id = ${orderId}::uuid
      FOR UPDATE
    `;

    const order = lockedRows[0];
    if (!order) {
      throw new AppError("NOT_FOUND", 404, "Không tìm thấy đơn hàng.");
    }

    if (
      order.status === OrderStatus.CONFIRMED &&
      order.paymentIdempotencyKey === paymentIdempotencyKey
    ) {
      const existing = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true },
      });
      return { order: existing, idempotentReplay: true };
    }

    if (
      order.paymentIdempotencyKey !== null &&
      order.paymentIdempotencyKey !== paymentIdempotencyKey
    ) {
      throw new AppError(
        "IDEMPOTENCY_CONFLICT",
        409,
        "Đơn hàng đã được xác nhận với một paymentIdempotencyKey khác.",
      );
    }

    assertValidOrderTransition(order.status, OrderStatus.CONFIRMED);

    if (order.expiresAt.getTime() <= Date.now()) {
      throw new AppError(
        "RESERVATION_EXPIRED",
        409,
        "Đơn giữ chỗ đã quá hạn thanh toán. Vui lòng hủy đơn hoặc tạo đơn mới.",
      );
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.CONFIRMED,
        confirmedAt: new Date(),
        paymentIdempotencyKey,
      },
      include: { items: true },
    });

    return { order: updated, idempotentReplay: false };
  });
}

async function transitionOrderWithoutStockChange(
  orderId: string,
  targetStatus: OrderStatus,
  timestampField: "shippedAt" | "completedAt",
) {
  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<{ id: string; status: OrderStatus }[]>`
      SELECT id::text AS id, status
      FROM orders
      WHERE id = ${orderId}::uuid
      FOR UPDATE
    `;

    const order = lockedRows[0];
    if (!order) {
      throw new AppError("NOT_FOUND", 404, "Không tìm thấy đơn hàng.");
    }

    assertValidOrderTransition(order.status, targetStatus);

    return tx.order.update({
      where: { id: orderId },
      data: {
        status: targetStatus,
        [timestampField]: new Date(),
      },
      include: { items: true },
    });
  });
}

export async function shipOrder(orderId: string) {
  return transitionOrderWithoutStockChange(
    orderId,
    OrderStatus.SHIPPING,
    "shippedAt",
  );
}

export async function completeOrder(orderId: string) {
  return transitionOrderWithoutStockChange(
    orderId,
    OrderStatus.COMPLETED,
    "completedAt",
  );
}

/**
 * Cancels a PENDING or CONFIRMED order and atomically restocks all items
 * with RESTOCK_ON_CANCEL entries in inventory_logs.
 */
export async function cancelOrder(orderId: string, reason?: string) {
  return prisma.$transaction(async (tx) => {
    const lockedOrderRows = await tx.$queryRaw<
      { id: string; orderCode: string; status: OrderStatus }[]
    >`
      SELECT id::text AS id, order_code AS "orderCode", status
      FROM orders
      WHERE id = ${orderId}::uuid
      FOR UPDATE
    `;

    const order = lockedOrderRows[0];
    if (!order) {
      throw new AppError("NOT_FOUND", 404, "Không tìm thấy đơn hàng.");
    }

    assertValidOrderTransition(order.status, OrderStatus.CANCELLED);

    const items = await tx.orderItem.findMany({
      where: { orderId },
      orderBy: { productId: "asc" },
    });

    const logEntries: {
      productId: string;
      orderId: string;
      changeType: InventoryChangeType;
      quantityChange: number;
      stockBefore: number;
      stockAfter: number;
      note: string;
    }[] = [];

    for (const item of items) {
      const lockedProductRows = await tx.$queryRaw<{ stock: number }[]>`
        SELECT stock
        FROM products
        WHERE id = ${item.productId}::uuid
        FOR UPDATE
      `;

      const currentStock = lockedProductRows[0]?.stock ?? 0;

      const updatedRows = await tx.$queryRaw<{ stock: number }[]>`
        UPDATE products
        SET stock = stock + ${item.quantity},
            version = version + 1,
            updated_at = NOW()
        WHERE id = ${item.productId}::uuid
        RETURNING stock
      `;

      logEntries.push({
        productId: item.productId,
        orderId,
        changeType: InventoryChangeType.RESTOCK_ON_CANCEL,
        quantityChange: item.quantity,
        stockBefore: currentStock,
        stockAfter: updatedRows[0].stock,
        note: reason
          ? `Restock on cancel (${order.orderCode}): ${reason}`
          : `Restock on cancel (${order.orderCode})`,
      });
    }

    if (logEntries.length > 0) {
      await tx.inventoryLog.createMany({ data: logEntries });
    }

    return tx.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.CANCELLED,
        cancelledAt: new Date(),
      },
      include: { items: true },
    });
  });
}

/**
 * Finds expired PENDING reservations and releases their reserved stock back to inventory.
 */
export async function releaseExpiredPendingOrders() {
  const expiredOrders = await prisma.order.findMany({
    where: {
      status: OrderStatus.PENDING,
      expiresAt: { lte: new Date() },
    },
    select: { id: true, orderCode: true },
    orderBy: { expiresAt: "asc" },
    take: 100,
  });

  const releasedOrderIds: string[] = [];

  for (const expired of expiredOrders) {
    try {
      await cancelOrder(expired.id, "EXPIRED_RESERVATION");
      releasedOrderIds.push(expired.id);
    } catch (error) {
      if (
        error instanceof AppError &&
        error.code === "INVALID_STATE_TRANSITION"
      ) {
        continue;
      }
      throw error;
    }
  }

  return {
    releasedCount: releasedOrderIds.length,
    releasedOrderIds,
  };
}

export async function listOrders(status?: OrderStatus) {
  return prisma.order.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      items: true,
    },
  });
}

export async function getOrderById(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      inventoryLogs: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!order) {
    throw new AppError("NOT_FOUND", 404, "Không tìm thấy đơn hàng.");
  }

  return order;
}
