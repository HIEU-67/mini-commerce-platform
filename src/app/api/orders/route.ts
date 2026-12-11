import { OrderStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth/session";
import { handleApiError, parseJsonBody } from "@/lib/errors/http-handler";
import { createOrder, listOrders } from "@/lib/services/order.service";
import { createOrderSchema } from "@/lib/validators/order.schema";

const statusQuerySchema = z.nativeEnum(OrderStatus).optional();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status") ?? undefined;
    const status = statusQuerySchema.parse(rawStatus);
    const orders = await listOrders(status);
    return NextResponse.json({ orders });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const input = createOrderSchema.parse(body);
    const session = getSessionFromRequest(request);
    const result = await createOrder(input, session?.sub ?? null);
    return NextResponse.json(
      {
        order: result.order,
        idempotentReplay: result.idempotentReplay,
      },
      { status: result.idempotentReplay ? 200 : 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
