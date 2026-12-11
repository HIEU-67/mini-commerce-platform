import { NextResponse } from "next/server";
import { assertAdminAuthorized } from "@/lib/auth/admin-guard";
import { handleApiError } from "@/lib/errors/http-handler";
import { completeOrder } from "@/lib/services/order.service";
import { uuidSchema } from "@/lib/validators/order.schema";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertAdminAuthorized(request);
    const { id } = await context.params;
    const orderId = uuidSchema.parse(id);
    const order = await completeOrder(orderId);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
