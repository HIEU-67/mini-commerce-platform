import { z } from "zod";

export const uuidSchema = z.string().uuid("ID phải đúng định dạng UUID.");

export const orderItemInputSchema = z.object({
  productId: uuidSchema,
  quantity: z
    .number({ message: "Số lượng phải là số nguyên." })
    .int("Số lượng phải là số nguyên.")
    .min(1, "Số lượng tối thiểu là 1.")
    .max(1000, "Số lượng tối đa mỗi sản phẩm là 1000."),
});

export const createOrderSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "idempotencyKey tối thiểu 8 ký tự.")
    .max(128, "idempotencyKey tối đa 128 ký tự."),
  customerName: z
    .string()
    .trim()
    .min(2, "Họ tên người nhận tối thiểu 2 ký tự.")
    .max(120, "Họ tên tối đa 120 ký tự."),
  customerPhone: z
    .string()
    .trim()
    .min(8, "Số điện thoại tối thiểu 8 ký tự.")
    .max(20, "Số điện thoại tối đa 20 ký tự.")
    .regex(/^[0-9+\-\s()]+$/, "Số điện thoại chứa ký tự không hợp lệ."),
  shippingAddress: z
    .string()
    .trim()
    .min(5, "Địa chỉ giao hàng tối thiểu 5 ký tự.")
    .max(500, "Địa chỉ giao hàng tối đa 500 ký tự."),
  note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự.").optional(),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Đơn hàng phải có ít nhất 1 sản phẩm.")
    .max(50, "Đơn hàng tối đa 50 dòng sản phẩm."),
});

export const confirmOrderSchema = z.object({
  paymentIdempotencyKey: z
    .string()
    .trim()
    .min(8, "paymentIdempotencyKey tối thiểu 8 ký tự.")
    .max(128, "paymentIdempotencyKey tối đa 128 ký tự."),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(255, "Lý do hủy tối đa 255 ký tự.").optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ConfirmOrderInput = z.infer<typeof confirmOrderSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
