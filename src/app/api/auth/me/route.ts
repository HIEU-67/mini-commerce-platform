import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  getSessionFromRequest,
} from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/http-handler";
import { getPublicUserById } from "@/lib/services/auth.service";

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ user: null });
    }

    const user = await getPublicUserById(session.sub);
    if (!user) {
      const response = NextResponse.json({ user: null });
      response.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0));
      return response;
    }

    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
