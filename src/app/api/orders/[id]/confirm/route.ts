import { NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/errors/http-handler";
import { confirmOrderPayment } from "@/lib/services/order.service";
import { confirmOrderSchema, uuidSchema } from "@/lib/validators/order.schema";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const orderId = uuidSchema.parse(id);
    const body = await parseJsonBody(request);
    const input = confirmOrderSchema.parse(body);

    const result = await confirmOrderPayment(
      orderId,
      input.paymentIdempotencyKey,
    );

    return NextResponse.json({
      order: result.order,
      idempotentReplay: result.idempotentReplay,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
