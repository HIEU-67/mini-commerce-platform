import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  inventoryLogQuerySchema,
  restockProductSchema,
} from "@/lib/validators/inventory.schema";
import {
  cancelOrderSchema,
  confirmOrderSchema,
  createOrderSchema,
  uuidSchema,
} from "@/lib/validators/order.schema";

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";

describe("Zod Schema Validation & Zero-Trust Stripping", () => {
  it("accepts a valid createOrder payload and strips extra untrusted fields", () => {
    const untrustedPayload = {
      idempotencyKey: "order-key-12345678",
      customerName: "Nguyen Van A",
      customerPhone: "0901234567",
      shippingAddress: "123 Le Loi, Quan 1, TP HCM",
      note: "Giao gio hanh chinh",
      // Tampered fields from client must be stripped
      price: 1,
      totalAmount: 1,
      status: "COMPLETED",
      items: [
        {
          productId: VALID_UUID,
          quantity: 2,
          unitPrice: 1,
          lineTotal: 2,
        },
      ],
    };

    const parsed = createOrderSchema.parse(untrustedPayload);

    expect(parsed).toEqual({
      idempotencyKey: "order-key-12345678",
      customerName: "Nguyen Van A",
      customerPhone: "0901234567",
      shippingAddress: "123 Le Loi, Quan 1, TP HCM",
      note: "Giao gio hanh chinh",
      items: [{ productId: VALID_UUID, quantity: 2 }],
    });

    expect("price" in parsed).toBe(false);
    expect("totalAmount" in parsed).toBe(false);
    expect("status" in parsed).toBe(false);
    expect("unitPrice" in parsed.items[0]).toBe(false);
  });

  it("rejects zero, negative, and non-integer quantities", () => {
    for (const badQty of [0, -1, 1.5, 1001]) {
      expect(() =>
        createOrderSchema.parse({
          idempotencyKey: "order-key-12345678",
          customerName: "Nguyen Van A",
          customerPhone: "0901234567",
          shippingAddress: "123 Le Loi, Quan 1",
          items: [{ productId: VALID_UUID, quantity: badQty }],
        }),
      ).toThrow(ZodError);
    }
  });

  it("rejects missing required fields, empty items, invalid UUID, and short/empty idempotencyKey", () => {
    // Missing customerName & empty items
    expect(() =>
      createOrderSchema.parse({
        idempotencyKey: "order-key-12345678",
        customerPhone: "0901234567",
        shippingAddress: "123 Le Loi, Quan 1",
        items: [],
      }),
    ).toThrow(ZodError);

    // Invalid UUID
    expect(() => uuidSchema.parse("not-a-uuid")).toThrow(ZodError);

    // Empty / too-short idempotencyKey
    for (const badKey of ["", "   ", "short"]) {
      expect(() =>
        createOrderSchema.parse({
          idempotencyKey: badKey,
          customerName: "Nguyen Van A",
          customerPhone: "0901234567",
          shippingAddress: "123 Le Loi, Quan 1",
          items: [{ productId: VALID_UUID, quantity: 1 }],
        }),
      ).toThrow(ZodError);

      expect(() =>
        confirmOrderSchema.parse({ paymentIdempotencyKey: badKey }),
      ).toThrow(ZodError);
    }
  });

  it("validates restockProductSchema, cancelOrderSchema, and inventoryLogQuerySchema", () => {
    expect(restockProductSchema.parse({ quantity: 5, note: "Nhap lo moi" })).toEqual({
      quantity: 5,
      note: "Nhap lo moi",
    });

    expect(() => restockProductSchema.parse({ quantity: 0 })).toThrow(ZodError);
    expect(() => restockProductSchema.parse({ quantity: -10 })).toThrow(ZodError);
    expect(() => restockProductSchema.parse({ quantity: 2.2 })).toThrow(ZodError);

    expect(cancelOrderSchema.parse({ reason: "Doi y" })).toEqual({ reason: "Doi y" });
    expect(inventoryLogQuerySchema.parse({ productId: VALID_UUID, limit: "25" })).toEqual({
      productId: VALID_UUID,
      limit: 25,
    });
  });
});
