import { NextResponse } from "next/server";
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
    const { id } = await context.params;
    const orderId = uuidSchema.parse(id);

    const body = await parseOptionalJsonBody(request);
    const reason =
      body !== undefined ? cancelOrderSchema.parse(body).reason : undefined;

    const order = await cancelOrder(orderId, reason);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
