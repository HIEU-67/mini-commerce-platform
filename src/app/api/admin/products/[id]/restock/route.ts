import { NextResponse } from "next/server";
import { assertAdminAuthorized } from "@/lib/auth/admin-guard";
import { handleApiError, parseJsonBody } from "@/lib/errors/http-handler";
import { restockProduct } from "@/lib/services/inventory.service";
import { restockProductSchema } from "@/lib/validators/inventory.schema";
import { uuidSchema } from "@/lib/validators/order.schema";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertAdminAuthorized(request);
    const { id } = await context.params;
    const productId = uuidSchema.parse(id);
    const body = await parseJsonBody(request);
    const input = restockProductSchema.parse(body);

    const product = await restockProduct(productId, input);
    return NextResponse.json({ product });
  } catch (error) {
    return handleApiError(error);
  }
}
