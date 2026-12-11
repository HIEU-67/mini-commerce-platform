import { NextResponse } from "next/server";
import { assertAdminAuthorized } from "@/lib/auth/admin-guard";
import {
  handleApiError,
  parseOptionalJsonBody,
} from "@/lib/errors/http-handler";
import { cancelOrder } from "@/lib/services/order.service";
import { cancelOrderSchema, uuidSchema } from "@/lib/validators/order.schema";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertAdminAuthorized(request);
    const { id } = await context.params;
    const orderId = uuidSchema.parse(id);
    const body = await parseOptionalJsonBody(request);
    const reason =
      body !== undefined ? cancelOrderSchema.parse(body).reason : "Admin cancelled";
    const order = await cancelOrder(orderId, reason);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
