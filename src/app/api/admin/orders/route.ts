import { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdminAuthorized } from "@/lib/auth/admin-guard";
import { handleApiError } from "@/lib/errors/http-handler";
import { listOrders } from "@/lib/services/order.service";

const statusQuerySchema = z.nativeEnum(OrderStatus).optional();

export async function GET(request: Request) {
  try {
    assertAdminAuthorized(request);
    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status") ?? undefined;
    const status = statusQuerySchema.parse(rawStatus);
    const orders = await listOrders(status);
    return NextResponse.json({ orders });
  } catch (error) {
    return handleApiError(error);
  }
}
