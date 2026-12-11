import { InventoryChangeType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import { createOrder } from "@/lib/services/order.service";
import {
  assertIsolatedTestDatabase,
  createTestProduct,
  resetTestDatabase,
} from "../helpers/test-db";

describe("Concurrency Tests: Anti-Overselling & Deadlock Safety (mini_commerce_test)", () => {
  beforeAll(() => {
    assertIsolatedTestDatabase();
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("allows at most 5 orders when 20 parallel requests buy 1 unit each from stock=5", async () => {
    const initialStock = 5;
    const totalRequests = 20;
    const product = await createTestProduct({
      price: 100_000,
      stock: initialStock,
    });

    const results = await Promise.allSettled(
      Array.from({ length: totalRequests }, (_, idx) =>
        createOrder({
          idempotencyKey: `conc-single-${idx}-${Date.now()}`,
          customerName: `User ${idx}`,
          customerPhone: "0901234567",
          shippingAddress: `Address ${idx}`,
          items: [{ productId: product.id, quantity: 1 }],
        }),
      ),
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected",
    );

    expect(fulfilled).toHaveLength(5);
    expect(rejected).toHaveLength(15);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(AppError);
      expect((failure.reason as AppError).code).toBe("OUT_OF_STOCK");
    }

    const finalProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(finalProduct.stock).toBe(0);
    expect(finalProduct.stock).toBeGreaterThanOrEqual(0);

    const ordersCount = await prisma.order.count();
    expect(ordersCount).toBe(5);

    const reserveLogs = await prisma.inventoryLog.findMany({
      where: {
        productId: product.id,
        changeType: InventoryChangeType.RESERVE,
      },
    });
    expect(reserveLogs).toHaveLength(5);
    const totalDelta = reserveLogs.reduce(
      (sum, log) => sum + log.quantityChange,
      0,
    );
    expect(totalDelta).toBe(-5);
  });

  it("never oversells when 15 parallel requests buy 2 units each from stock=5 (max 2 succeed, stock=1)", async () => {
    const product = await createTestProduct({ price: 200_000, stock: 5 });

    const results = await Promise.allSettled(
      Array.from({ length: 15 }, (_, idx) =>
        createOrder({
          idempotencyKey: `conc-pair-${idx}-${Date.now()}`,
          customerName: `Buyer ${idx}`,
          customerPhone: "0907654321",
          shippingAddress: `Street ${idx}`,
          items: [{ productId: product.id, quantity: 2 }],
        }),
      ),
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected",
    );

    expect(fulfilled).toHaveLength(2);
    expect(rejected).toHaveLength(13);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(AppError);
      expect((failure.reason as AppError).code).toBe("OUT_OF_STOCK");
    }

    const finalProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(finalProduct.stock).toBe(1);

    const reserveLogs = await prisma.inventoryLog.findMany({
      where: {
        productId: product.id,
        changeType: InventoryChangeType.RESERVE,
      },
    });
    const totalDelta = reserveLogs.reduce(
      (sum, log) => sum + log.quantityChange,
      0,
    );
    expect(totalDelta).toBe(-4);
    expect(5 + totalDelta).toBe(finalProduct.stock);
  });

  it("prevents deadlocks when concurrent requests lock products A & B in opposite input orders", async () => {
    const productA = await createTestProduct({ price: 100_000, stock: 4 });
    const productB = await createTestProduct({ price: 150_000, stock: 4 });

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) => {
        const items =
          idx % 2 === 0
            ? [
                { productId: productA.id, quantity: 1 },
                { productId: productB.id, quantity: 1 },
              ]
            : [
                { productId: productB.id, quantity: 1 },
                { productId: productA.id, quantity: 1 },
              ];

        return createOrder({
          idempotencyKey: `conc-cross-${idx}-${Date.now()}`,
          customerName: `Cross Buyer ${idx}`,
          customerPhone: "0901122334",
          shippingAddress: `Cross Addr ${idx}`,
          items,
        });
      }),
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected",
    );

    expect(fulfilled).toHaveLength(4);
    expect(rejected).toHaveLength(6);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(AppError);
      expect((failure.reason as AppError).code).toBe("OUT_OF_STOCK");
    }

    const [finalA, finalB] = await Promise.all([
      prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
      prisma.product.findUniqueOrThrow({ where: { id: productB.id } }),
    ]);
    expect(finalA.stock).toBe(0);
    expect(finalB.stock).toBe(0);
  });

  it("deduplicates concurrent requests sharing the exact same idempotencyKey", async () => {
    const product = await createTestProduct({ price: 100_000, stock: 5 });
    const sharedKey = `same-key-race-${Date.now()}`;

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        createOrder({
          idempotencyKey: sharedKey,
          customerName: "Same Customer",
          customerPhone: "0909998887",
          shippingAddress: "Same Address 123",
          items: [{ productId: product.id, quantity: 1 }],
        }),
      ),
    );

    const orderIds = new Set(results.map((r) => r.order.id));
    expect(orderIds.size).toBe(1);
    expect(await prisma.order.count()).toBe(1);

    const finalProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(finalProduct.stock).toBe(4);
  });
});
