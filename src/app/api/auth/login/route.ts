import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  signSessionToken,
} from "@/lib/auth/session";
import { handleApiError, parseJsonBody } from "@/lib/errors/http-handler";
import { authenticateUser } from "@/lib/services/auth.service";
import { loginSchema } from "@/lib/validators/auth.schema";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const input = loginSchema.parse(body);
    const user = await authenticateUser(input);

    const token = signSessionToken(user);
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
