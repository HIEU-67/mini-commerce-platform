import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  signSessionToken,
} from "@/lib/auth/session";
import { handleApiError, parseJsonBody } from "@/lib/errors/http-handler";
import { registerCustomer } from "@/lib/services/auth.service";
import { registerSchema } from "@/lib/validators/auth.schema";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const input = registerSchema.parse(body);
    const user = await registerCustomer(input);

    const token = signSessionToken(user);
    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
