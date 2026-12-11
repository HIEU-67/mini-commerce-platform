import { NextResponse } from "next/server";
import { assertAdminAuthorized } from "@/lib/auth/admin-guard";
import { handleApiError } from "@/lib/errors/http-handler";
import { listInventoryLogs } from "@/lib/services/inventory.service";
import { inventoryLogQuerySchema } from "@/lib/validators/inventory.schema";

export async function GET(request: Request) {
  try {
    assertAdminAuthorized(request);
    const { searchParams } = new URL(request.url);
    const query = inventoryLogQuerySchema.parse({
      productId: searchParams.get("productId") ?? undefined,
      orderId: searchParams.get("orderId") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const logs = await listInventoryLogs(query);
    return NextResponse.json({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}
