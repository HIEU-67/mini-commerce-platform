import { InventoryChangeType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import type { RestockProductInput } from "@/lib/validators/inventory.schema";

export async function listProducts() {
  return prisma.product.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      sku: true,
      name: true,
      description: true,
      price: true,
      stock: true,
      version: true,
      isActive: true,
      updatedAt: true,
    },
  });
}

/**
 * Atomically increments product stock and records an IMPORT_STOCK audit log.
 */
export async function restockProduct(
  productId: string,
  input: RestockProductInput,
) {
  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<{ id: string; stock: number }[]>`
      SELECT id::text AS id, stock
      FROM products
      WHERE id = ${productId}::uuid
      FOR UPDATE
    `;

    const existing = lockedRows[0];
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Không tìm thấy sản phẩm.");
    }

    const updatedRows = await tx.$queryRaw<{ stock: number; version: number }[]>`
      UPDATE products
      SET stock = stock + ${input.quantity},
          version = version + 1,
          updated_at = NOW()
      WHERE id = ${productId}::uuid
      RETURNING stock, version
    `;

    const updated = updatedRows[0];

    await tx.inventoryLog.create({
      data: {
        productId,
        orderId: null,
        changeType: InventoryChangeType.IMPORT_STOCK,
        quantityChange: input.quantity,
        stockBefore: existing.stock,
        stockAfter: updated.stock,
        note: input.note ?? "Admin manual restock",
      },
    });

    return tx.product.findUniqueOrThrow({
      where: { id: productId },
    });
  });
}

export async function listInventoryLogs(filters: {
  productId?: string;
  orderId?: string;
  limit: number;
}) {
  return prisma.inventoryLog.findMany({
    where: {
      ...(filters.productId ? { productId: filters.productId } : {}),
      ...(filters.orderId ? { orderId: filters.orderId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: filters.limit,
    include: {
      product: {
        select: { id: true, sku: true, name: true },
      },
      order: {
        select: { id: true, orderCode: true, status: true },
      },
    },
  });
}
