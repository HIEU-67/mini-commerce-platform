import crypto from "node:crypto";
import type { UserRole } from "@prisma/client";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors/app-error";

export const SESSION_COOKIE_NAME = "mc_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  iat: number;
  exp: number;
}

function getAuthSecret(): string {
  const secret =
    process.env.AUTH_SECRET?.trim() || process.env.APP_SECRET?.trim();
  if (!secret) {
    throw new AppError(
      "INTERNAL_ERROR",
      500,
      "Thiếu cấu hình AUTH_SECRET hoặc APP_SECRET để ký phiên đăng nhập.",
    );
  }
  return secret;
}

function signPayloadEncoded(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

export function signSessionToken(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    iat: nowSeconds,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signPayloadEncoded(encodedPayload, getAuthSecret());
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) {
      return null;
    }

    const [encodedPayload, providedSig] = parts;
    if (!encodedPayload || !providedSig) {
      return null;
    }

    const expectedSig = signPayloadEncoded(encodedPayload, getAuthSecret());
    const providedBuf = Buffer.from(providedSig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;

    if (
      !decoded.sub ||
      !decoded.email ||
      !decoded.name ||
      (decoded.role !== "CUSTOMER" && decoded.role !== "ADMIN") ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }

    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return decoded as SessionPayload;
  } catch {
    return null;
  }
}

export function parseCookieValue(
  cookieHeader: string | null,
  cookieName: string,
): string | null {
  if (!cookieHeader) return null;

  for (const rawPart of cookieHeader.split(";")) {
    const eqIndex = rawPart.indexOf("=");
    if (eqIndex === -1) continue;
    const name = rawPart.slice(0, eqIndex).trim();
    if (name === cookieName) {
      const value = rawPart.slice(eqIndex + 1).trim();
      return decodeURIComponent(value);
    }
  }
  return null;
}

export function getSessionFromRequest(request: Request): SessionPayload | null {
  const token = parseCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME,
  );
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function getSessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}
