import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors/http-handler";
import { getOrderById } from "@/lib/services/order.service";
import { uuidSchema } from "@/lib/validators/order.schema";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const orderId = uuidSchema.parse(id);
    const order = await getOrderById(orderId);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
