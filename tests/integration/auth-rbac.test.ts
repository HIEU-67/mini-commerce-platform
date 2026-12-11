import { UserRole } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as adminOrdersGet } from "@/app/api/admin/orders/route";
import { POST as adminRestockPost } from "@/app/api/admin/products/[id]/restock/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as createOrderPost } from "@/app/api/orders/route";
import { hashPassword } from "@/lib/auth/password";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import {
  assertIsolatedTestDatabase,
  createTestProduct,
  resetTestDatabase,
} from "../helpers/test-db";

function extractSessionCookie(response: Response): string {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) {
    throw new Error("Expected set-cookie header on auth response");
  }
  const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) {
    throw new Error("Session cookie not found in set-cookie header");
  }
  return `${SESSION_COOKIE_NAME}=${match[1]}`;
}

describe("Integration Tests: Auth & Admin RBAC (mini_commerce_test)", () => {
  beforeAll(() => {
    assertIsolatedTestDatabase();
    if (!process.env.AUTH_SECRET && !process.env.APP_SECRET) {
      process.env.AUTH_SECRET = "integration_test_auth_secret_32_chars";
    }
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("registers CUSTOMER (ignoring tampered role), sets HttpOnly cookie, and links order.userId", async () => {
    const registerRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Khach Moi",
          email: "khachmoi@example.com",
          password: "Password@123",
          role: "ADMIN", // must be stripped -> always CUSTOMER
        }),
      }),
    );

    expect(registerRes.status).toBe(201);
    const setCookieHeader = registerRes.headers.get("set-cookie") ?? "";
    expect(setCookieHeader).toContain("HttpOnly");
    expect(setCookieHeader.toLowerCase()).toContain("samesite=lax");

    const regData = (await registerRes.json()) as {
      user: { id: string; email: string; role: UserRole; passwordHash?: string };
    };
    expect(regData.user.role).toBe(UserRole.CUSTOMER);
    expect(regData.user.passwordHash).toBeUndefined();

    const cookieHeader = extractSessionCookie(registerRes);

    // Duplicate email rejected with 409
    const dupRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Khach Trung",
          email: "KHACHMOI@example.com",
          password: "Password@123",
        }),
      }),
    );
    expect(dupRes.status).toBe(409);

    // /api/auth/me returns authenticated user
    const meRes = await meGet(
      new Request("http://localhost:3000/api/auth/me", {
        headers: { cookie: cookieHeader },
      }),
    );
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as { user: { id: string } | null };
    expect(meData.user?.id).toBe(regData.user.id);

    // Creating order while logged in links order.userId
    const product = await createTestProduct({ price: 100_000, stock: 5 });
    const orderRes = await createOrderPost(
      new Request("http://localhost:3000/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieHeader,
        },
        body: JSON.stringify({
          idempotencyKey: "auth-linked-order-001",
          customerName: "Khach Moi",
          customerPhone: "0901234567",
          shippingAddress: "123 Le Loi",
          items: [{ productId: product.id, quantity: 1 }],
        }),
      }),
    );
    expect(orderRes.status).toBe(201);
    const orderData = (await orderRes.json()) as {
      order: { id: string; userId: string | null };
    };
    expect(orderData.order.userId).toBe(regData.user.id);

    // Logout clears cookie
    const logoutRes = await logoutPost();
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("enforces ADMIN role on /api/admin/* while still supporting x-admin-secret", async () => {
    const product = await createTestProduct({ price: 100_000, stock: 2 });

    await prisma.user.createMany({
      data: [
        {
          email: "customer@test.local",
          name: "Customer",
          passwordHash: hashPassword("Pass@12345"),
          role: UserRole.CUSTOMER,
        },
        {
          email: "admin@test.local",
          name: "Admin",
          passwordHash: hashPassword("Pass@12345"),
          role: UserRole.ADMIN,
        },
      ],
    });

    const prevAdminSecret = process.env.ADMIN_API_SECRET;
    process.env.ADMIN_API_SECRET = "test-admin-secret-value";

    try {
      // 1. Unauthenticated -> 401
      const unauthRes = await adminOrdersGet(
        new Request("http://localhost:3000/api/admin/orders"),
      );
      expect(unauthRes.status).toBe(401);

      // 2. CUSTOMER cookie -> 403
      const custLogin = await loginPost(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "customer@test.local",
            password: "Pass@12345",
          }),
        }),
      );
      const custCookie = extractSessionCookie(custLogin);

      const custAdminRes = await adminOrdersGet(
        new Request("http://localhost:3000/api/admin/orders", {
          headers: { cookie: custCookie },
        }),
      );
      expect(custAdminRes.status).toBe(403);

      // 3. ADMIN cookie -> 200
      const adminLogin = await loginPost(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "admin@test.local",
            password: "Pass@12345",
          }),
        }),
      );
      const adminCookie = extractSessionCookie(adminLogin);

      const adminOkRes = await adminOrdersGet(
        new Request("http://localhost:3000/api/admin/orders", {
          headers: { cookie: adminCookie },
        }),
      );
      expect(adminOkRes.status).toBe(200);

      // 4. x-admin-secret header still works for direct API calls
      const secretRes = await adminRestockPost(
        new Request(
          `http://localhost:3000/api/admin/products/${product.id}/restock`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-admin-secret": "test-admin-secret-value",
            },
            body: JSON.stringify({ quantity: 5, note: "API secret restock" }),
          },
        ),
        { params: Promise.resolve({ id: product.id }) },
      );
      expect(secretRes.status).toBe(200);
      const restockPayload = (await secretRes.json()) as {
        product: { stock: number };
      };
      expect(restockPayload.product.stock).toBe(7);
    } finally {
      if (prevAdminSecret === undefined) {
        delete process.env.ADMIN_API_SECRET;
      } else {
        process.env.ADMIN_API_SECRET = prevAdminSecret;
      }
    }
  });
});
