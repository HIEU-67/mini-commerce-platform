import { z } from "zod";
import { uuidSchema } from "./order.schema";

export const restockProductSchema = z.object({
  quantity: z
    .number({ message: "Số lượng nhập kho phải là số nguyên." })
    .int("Số lượng nhập kho phải là số nguyên.")
    .min(1, "Số lượng nhập kho tối thiểu là 1.")
    .max(100000, "Số lượng nhập kho vượt quá giới hạn cho phép."),
  note: z.string().trim().max(255, "Ghi chú tối đa 255 ký tự.").optional(),
});

export const inventoryLogQuerySchema = z.object({
  productId: uuidSchema.optional(),
  orderId: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type RestockProductInput = z.infer<typeof restockProductSchema>;
