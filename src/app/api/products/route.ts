import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors/http-handler";
import { listProducts } from "@/lib/services/inventory.service";

export async function GET() {
  try {
    const products = await listProducts();
    return NextResponse.json({ products });
  } catch (error) {
    return handleApiError(error);
  }
}
