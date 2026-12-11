import crypto from "node:crypto";
import { UserRole } from "@prisma/client";
import { AppError } from "@/lib/errors/app-error";
import { getSessionFromRequest } from "./session";

function matchesAdminSecret(request: Request): boolean {
  const configuredSecret = process.env.ADMIN_API_SECRET?.trim();
  if (!configuredSecret) {
    return false;
  }

  const providedSecret = request.headers.get("x-admin-secret")?.trim() ?? "";
  if (!providedSecret) {
    return false;
  }

  const expectedBuf = Buffer.from(configuredSecret, "utf8");
  const providedBuf = Buffer.from(providedSecret, "utf8");

  return (
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf)
  );
}

/**
 * Authorizes /api/admin/* endpoints via either:
 * 1) A valid x-admin-secret header (when ADMIN_API_SECRET is configured), or
 * 2) An authenticated HttpOnly session cookie with role === ADMIN.
 */
export function assertAdminAuthorized(request: Request): void {
  if (matchesAdminSecret(request)) {
    return;
  }

  const session = getSessionFromRequest(request);
  if (!session) {
    throw new AppError(
      "UNAUTHORIZED",
      401,
      "Vui lòng đăng nhập bằng tài khoản ADMIN để truy cập.",
    );
  }

  if (session.role !== UserRole.ADMIN) {
    throw new AppError(
      "FORBIDDEN",
      403,
      "Tài khoản của bạn không có quyền quản trị (ADMIN).",
    );
  }
}
