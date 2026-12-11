import { z } from "zod";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Họ tên tối thiểu 2 ký tự.")
    .max(120, "Họ tên tối đa 120 ký tự."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Email không hợp lệ.")
    .max(255, "Email tối đa 255 ký tự."),
  password: z
    .string()
    .min(8, "Mật khẩu tối thiểu 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Email không hợp lệ.")
    .max(255, "Email tối đa 255 ký tự."),
  password: z
    .string()
    .min(1, "Vui lòng nhập mật khẩu.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
