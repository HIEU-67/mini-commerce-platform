import { NextResponse } from "next/server";
import { assertAdminAuthorized } from "@/lib/auth/admin-guard";
import { handleApiError } from "@/lib/errors/http-handler";
import { releaseExpiredPendingOrders } from "@/lib/services/order.service";

export async function POST(request: Request) {
  try {
    assertAdminAuthorized(request);
    const result = await releaseExpiredPendingOrders();
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
