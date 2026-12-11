import { UserRole } from "@prisma/client";
import { beforeAll, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { signSessionToken, verifySessionToken } from "@/lib/auth/session";
import { loginSchema, registerSchema } from "@/lib/validators/auth.schema";

describe("Auth Unit Tests: Password, Session Token & Zod Schemas", () => {
  beforeAll(() => {
    if (!process.env.AUTH_SECRET && !process.env.APP_SECRET) {
      process.env.AUTH_SECRET = "unit_test_auth_secret_32_characters_ok";
    }
  });

  it("hashes and verifies passwords with scrypt and timingSafeEqual", () => {
    const hash1 = hashPassword("StrongPass@123");
    const hash2 = hashPassword("StrongPass@123");

    expect(hash1).not.toBe(hash2);
    expect(verifyPassword("StrongPass@123", hash1)).toBe(true);
    expect(verifyPassword("WrongPass@123", hash1)).toBe(false);
    expect(verifyPassword("StrongPass@123", "invalid-format")).toBe(false);
  });

  it("signs and verifies HMAC session tokens and rejects tampered tokens", () => {
    const token = signSessionToken({
      id: "550e8400-e29b-41d4-a716-446655440000",
      email: "admin@minicommerce.local",
      name: "Admin",
      role: UserRole.ADMIN,
    });

    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.email).toBe("admin@minicommerce.local");
    expect(verified?.role).toBe(UserRole.ADMIN);

    const [payloadPart, sigPart] = token.split(".");
    const tamperedSig = `${sigPart.slice(0, -1)}${sigPart.endsWith("A") ? "B" : "A"}`;
    expect(verifySessionToken(`${payloadPart}.${tamperedSig}`)).toBeNull();
    expect(verifySessionToken("bad.token.format")).toBeNull();
  });

  it("strips extra role field in registerSchema and normalizes email", () => {
    const parsed = registerSchema.parse({
      name: "  Nguyen Van Khach ",
      email: "  USER@Example.COM ",
      password: "Password123",
      role: "ADMIN",
    });

    expect(parsed).toEqual({
      name: "Nguyen Van Khach",
      email: "user@example.com",
      password: "Password123",
    });
    expect("role" in parsed).toBe(false);

    expect(() =>
      registerSchema.parse({
        name: "A",
        email: "bad-email",
        password: "123",
      }),
    ).toThrow();

    expect(
      loginSchema.parse({ email: " ADMIN@Site.VN ", password: "secret" }),
    ).toEqual({
      email: "admin@site.vn",
      password: "secret",
    });
  });
});
