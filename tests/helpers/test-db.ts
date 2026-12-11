import crypto from "node:crypto";
import { InventoryChangeType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export function assertIsolatedTestDatabase(): void {
  const testUrl = process.env.DATABASE_URL_TEST;
  const activeUrl = process.env.DATABASE_URL;

  if (!testUrl) {
    throw new Error(
      "DATABASE_URL_TEST is required to run database integration and concurrency tests.",
    );
  }

  if (activeUrl !== testUrl) {
    throw new Error(
      "Safety check failed: active DATABASE_URL does not match DATABASE_URL_TEST.",
    );
  }
}

export async function resetTestDatabase(): Promise<void> {
  assertIsolatedTestDatabase();
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "inventory_logs", "order_items", "orders", "products", "users" RESTART IDENTITY CASCADE',
  );
}

export async function createTestProduct(overrides?: {
  sku?: string;
  name?: string;
  price?: number;
  stock?: number;
  isActive?: boolean;
}) {
  const sku =
    overrides?.sku ?? `SKU-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const stock = overrides?.stock ?? 10;
  const price = overrides?.price ?? 100_000;

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        sku,
        name: overrides?.name ?? `Test Product ${sku}`,
        description: "Test product",
        price,
        stock,
        isActive: overrides?.isActive ?? true,
      },
    });

    if (stock > 0) {
      await tx.inventoryLog.create({
        data: {
          productId: product.id,
          orderId: null,
          changeType: InventoryChangeType.IMPORT_STOCK,
          quantityChange: stock,
          stockBefore: 0,
          stockAfter: stock,
          note: "Test fixture initial stock",
        },
      });
    }

    return product;
  });
}
