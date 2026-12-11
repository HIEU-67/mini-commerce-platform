import { InventoryChangeType, OrderStatus } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as createOrderRoute } from "@/app/api/orders/route";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import { listInventoryLogs, restockProduct } from "@/lib/services/inventory.service";
import {
  cancelOrder,
  completeOrder,
  confirmOrderPayment,
  createOrder,
  releaseExpiredPendingOrders,
  shipOrder,
} from "@/lib/services/order.service";
import {
  assertIsolatedTestDatabase,
  createTestProduct,
  resetTestDatabase,
} from "../helpers/test-db";

describe("Integration Tests: Order & Inventory Flow (mini_commerce_test)", () => {
  beforeAll(() => {
    assertIsolatedTestDatabase();
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("reserves stock on PENDING order, records RESERVE log, sets expiresAt, and enforces Zero-Trust pricing via API route", async () => {
    const product = await createTestProduct({ price: 250_000, stock: 10 });

    const request = new Request("http://localhost:3000/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: "api-zero-trust-key-001",
        customerName: "Tran Thi B",
        customerPhone: "0912345678",
        shippingAddress: "45 Nguyen Hue, Quan 1",
        // Tampered fields must be stripped & ignored
        price: 1,
        totalAmount: 1,
        status: "COMPLETED",
        items: [{ productId: product.id, quantity: 3, unitPrice: 1 }],
      }),
    });

    const response = await createOrderRoute(request);
    expect(response.status).toBe(201);

    const payload = (await response.json()) as {
      order: {
        id: string;
        status: OrderStatus;
        totalAmount: number;
        expiresAt: string;
        createdAt: string;
        items: Array<{ unitPrice: number; quantity: number; lineTotal: number }>;
      };
      idempotentReplay: boolean;
    };

    expect(payload.idempotentReplay).toBe(false);
    expect(payload.order.status).toBe(OrderStatus.PENDING);
    expect(payload.order.totalAmount).toBe(750_000);
    expect(payload.order.items[0].unitPrice).toBe(250_000);
    expect(payload.order.items[0].lineTotal).toBe(750_000);
    expect(new Date(payload.order.expiresAt).getTime()).toBeGreaterThan(
      new Date(payload.order.createdAt).getTime(),
    );

    const refreshedProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(refreshedProduct.stock).toBe(7);
    expect(refreshedProduct.version).toBe(2);

    const logs = await listInventoryLogs({ productId: product.id, limit: 10 });
    const reserveLog = logs.find(
      (log) => log.changeType === InventoryChangeType.RESERVE,
    );
    expect(reserveLog).toBeDefined();
    expect(reserveLog?.orderId).toBe(payload.order.id);
    expect(reserveLog?.quantityChange).toBe(-3);
    expect(reserveLog?.stockBefore).toBe(10);
    expect(reserveLog?.stockAfter).toBe(7);
  });

  it("handles idempotency on order creation and rejects conflicting payloads", async () => {
    const product = await createTestProduct({ price: 100_000, stock: 5 });

    const first = await createOrder({
      idempotencyKey: "create-idem-key-1234",
      customerName: "Le Van C",
      customerPhone: "0987654321",
      shippingAddress: "100 Hai Ba Trung",
      items: [{ productId: product.id, quantity: 2 }],
    });
    expect(first.idempotentReplay).toBe(false);

    const replay = await createOrder({
      idempotencyKey: "create-idem-key-1234",
      customerName: "Le Van C",
      customerPhone: "0987654321",
      shippingAddress: "100 Hai Ba Trung",
      items: [{ productId: product.id, quantity: 2 }],
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.order.id).toBe(first.order.id);

    const refreshed = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(refreshed.stock).toBe(3);

    await expect(
      createOrder({
        idempotencyKey: "create-idem-key-1234",
        customerName: "Le Van C",
        customerPhone: "0987654321",
        shippingAddress: "100 Hai Ba Trung",
        items: [{ productId: product.id, quantity: 1 }],
      }),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", statusCode: 409 });
  });

  it("confirms payment idempotently, ships, completes, and blocks invalid post-ship cancellation", async () => {
    const product = await createTestProduct({ price: 300_000, stock: 4 });

    const { order } = await createOrder({
      idempotencyKey: "flow-order-key-001",
      customerName: "Pham Van D",
      customerPhone: "0909090909",
      shippingAddress: "12 Tran Hung Dao",
      items: [{ productId: product.id, quantity: 1 }],
    });

    const confirm1 = await confirmOrderPayment(order.id, "pay-idem-key-001");
    expect(confirm1.idempotentReplay).toBe(false);
    expect(confirm1.order.status).toBe(OrderStatus.CONFIRMED);
    expect(confirm1.order.confirmedAt).not.toBeNull();

    // Idempotent replay with same paymentIdempotencyKey
    const confirm2 = await confirmOrderPayment(order.id, "pay-idem-key-001");
    expect(confirm2.idempotentReplay).toBe(true);
    expect(confirm2.order.status).toBe(OrderStatus.CONFIRMED);

    // Different paymentIdempotencyKey must conflict
    await expect(
      confirmOrderPayment(order.id, "pay-idem-key-other"),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", statusCode: 409 });

    // Stock remains 3 (not double-deducted on confirm)
    const afterConfirm = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(afterConfirm.stock).toBe(3);

    // Ship -> Complete
    const shipped = await shipOrder(order.id);
    expect(shipped.status).toBe(OrderStatus.SHIPPING);
    expect(shipped.shippedAt).not.toBeNull();

    // Cannot cancel once SHIPPING
    await expect(cancelOrder(order.id)).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      statusCode: 409,
    });

    const completed = await completeOrder(order.id);
    expect(completed.status).toBe(OrderStatus.COMPLETED);
    expect(completed.completedAt).not.toBeNull();
  });

  it("restocks inventory with RESTOCK_ON_CANCEL when cancelling PENDING or CONFIRMED orders", async () => {
    const product = await createTestProduct({ price: 150_000, stock: 10 });

    const orderPending = (
      await createOrder({
        idempotencyKey: "cancel-pending-key-001",
        customerName: "Khach 1",
        customerPhone: "0901112223",
        shippingAddress: "Dia chi 1",
        items: [{ productId: product.id, quantity: 2 }],
      })
    ).order;

    const orderConfirmed = (
      await createOrder({
        idempotencyKey: "cancel-confirmed-key-002",
        customerName: "Khach 2",
        customerPhone: "0904445556",
        shippingAddress: "Dia chi 2",
        items: [{ productId: product.id, quantity: 3 }],
      })
    ).order;
    await confirmOrderPayment(orderConfirmed.id, "pay-cancel-key-002");

    // Stock should now be 10 - 2 - 3 = 5
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock,
    ).toBe(5);

    const cancelledPending = await cancelOrder(orderPending.id, "Doi y");
    expect(cancelledPending.status).toBe(OrderStatus.CANCELLED);

    const cancelledConfirmed = await cancelOrder(orderConfirmed.id, "Het nhu cau");
    expect(cancelledConfirmed.status).toBe(OrderStatus.CANCELLED);

    const finalProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(finalProduct.stock).toBe(10);

    const logs = await prisma.inventoryLog.findMany({
      where: {
        productId: product.id,
        changeType: InventoryChangeType.RESTOCK_ON_CANCEL,
      },
      orderBy: { createdAt: "asc" },
    });
    expect(logs).toHaveLength(2);
    expect(logs[0].quantityChange).toBe(2);
    expect(logs[1].quantityChange).toBe(3);
  });

  it("rejects confirmation on expired PENDING order and releases only expired orders back to stock", async () => {
    const product = await createTestProduct({ price: 120_000, stock: 6 });

    const expiredOrder = (
      await createOrder({
        idempotencyKey: "expired-order-key-001",
        customerName: "Khach Qua Han",
        customerPhone: "0901002003",
        shippingAddress: "Dia chi qua han",
        items: [{ productId: product.id, quantity: 2 }],
      })
    ).order;

    const activeOrder = (
      await createOrder({
        idempotencyKey: "active-order-key-002",
        customerName: "Khach Con Han",
        customerPhone: "0904005006",
        shippingAddress: "Dia chi con han",
        items: [{ productId: product.id, quantity: 1 }],
      })
    ).order;

    // Force expiredOrder.expiresAt into the past
    await prisma.order.update({
      where: { id: expiredOrder.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    await expect(
      confirmOrderPayment(expiredOrder.id, "pay-expired-key-001"),
    ).rejects.toMatchObject({ code: "RESERVATION_EXPIRED", statusCode: 409 });

    const releaseResult = await releaseExpiredPendingOrders();
    expect(releaseResult.releasedCount).toBe(1);
    expect(releaseResult.releasedOrderIds).toEqual([expiredOrder.id]);

    const refreshedExpired = await prisma.order.findUniqueOrThrow({
      where: { id: expiredOrder.id },
    });
    const refreshedActive = await prisma.order.findUniqueOrThrow({
      where: { id: activeOrder.id },
    });
    expect(refreshedExpired.status).toBe(OrderStatus.CANCELLED);
    expect(refreshedActive.status).toBe(OrderStatus.PENDING);

    // 6 - 2 - 1 + 2 = 5
    const refreshedProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(refreshedProduct.stock).toBe(5);
  });

  it("rolls back entire multi-item transaction when any item is OUT_OF_STOCK", async () => {
    const productA = await createTestProduct({ price: 100_000, stock: 5 });
    const productB = await createTestProduct({ price: 200_000, stock: 1 });

    let caughtError: unknown;
    try {
      await createOrder({
        idempotencyKey: "rollback-multi-key-001",
        customerName: "Khach Rollback",
        customerPhone: "0908887776",
        shippingAddress: "Dia chi rollback",
        items: [
          { productId: productA.id, quantity: 3 },
          { productId: productB.id, quantity: 2 },
        ],
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(AppError);
    expect((caughtError as AppError).code).toBe("OUT_OF_STOCK");

    const checkA = await prisma.product.findUniqueOrThrow({
      where: { id: productA.id },
    });
    const checkB = await prisma.product.findUniqueOrThrow({
      where: { id: productB.id },
    });
    expect(checkA.stock).toBe(5);
    expect(checkA.version).toBe(1);
    expect(checkB.stock).toBe(1);
    expect(await prisma.order.count()).toBe(0);
  });

  it("restocks product atomically with IMPORT_STOCK log", async () => {
    const product = await createTestProduct({ price: 50_000, stock: 2 });

    const updated = await restockProduct(product.id, {
      quantity: 8,
      note: "Nhap bo sung",
    });

    expect(updated.stock).toBe(10);
    expect(updated.version).toBe(2);

    const logs = await prisma.inventoryLog.findMany({
      where: {
        productId: product.id,
        changeType: InventoryChangeType.IMPORT_STOCK,
      },
      orderBy: { createdAt: "desc" },
    });
    expect(logs[0].quantityChange).toBe(8);
    expect(logs[0].stockBefore).toBe(2);
    expect(logs[0].stockAfter).toBe(10);
    expect(logs[0].orderId).toBeNull();
  });

  it("enforces PostgreSQL CHECK (stock >= 0) constraint directly at database layer", async () => {
    const product = await createTestProduct({ price: 50_000, stock: 1 });

    await expect(
      prisma.$executeRaw`
        UPDATE products SET stock = -1 WHERE id = ${product.id}::uuid
      `,
    ).rejects.toThrow(/products_stock_non_negative|check constraint/i);
  });
});
