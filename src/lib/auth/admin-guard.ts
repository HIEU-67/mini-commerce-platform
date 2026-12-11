import crypto from "node:crypto";
import { AppError } from "@/lib/errors/app-error";

/**
 * Lightweight admin guard for /api/admin/* endpoints.
 * When ADMIN_API_SECRET is configured, callers must supply a matching `x-admin-secret` header.
 * When unset (local development), requests are permitted so local testing stays frictionless.
 */
export function assertAdminAuthorized(request: Request): void {
  const configuredSecret = process.env.ADMIN_API_SECRET?.trim();
  if (!configuredSecret) {
    return;
  }

  const providedSecret = request.headers.get("x-admin-secret")?.trim() ?? "";
  const expectedBuf = Buffer.from(configuredSecret, "utf8");
  const providedBuf = Buffer.from(providedSecret, "utf8");

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError(
      "UNAUTHORIZED",
      401,
      "Không có quyền truy cập tài nguyên quản trị.",
    );
  }
}
