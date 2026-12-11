import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./app-error";

/**
 * Converts domain and validation errors into standardized JSON responses
 * without exposing database internals or stack traces.
 */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Dữ liệu đầu vào không hợp lệ.",
          details: {
            issues: error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
        },
      },
      { status: 400 },
    );
  }

  console.error("[API_ERROR]", error instanceof Error ? error.name : "UnknownError");

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Đã xảy ra lỗi hệ thống nội bộ. Vui lòng thử lại sau.",
      },
    },
    { status: 500 },
  );
}

/**
 * Parses JSON request body safely and turns malformed JSON into a 400 AppError.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", 400, "Nội dung JSON không hợp lệ.");
  }
}

/**
 * Parses an optional JSON body; returns undefined when body is empty.
 */
export async function parseOptionalJsonBody(
  request: Request,
): Promise<unknown | undefined> {
  const raw = await request.text();
  if (!raw.trim()) {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("VALIDATION_ERROR", 400, "Nội dung JSON không hợp lệ.");
  }
}
