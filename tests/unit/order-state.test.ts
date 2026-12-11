import { OrderStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors/app-error";
import {
  ORDER_ALLOWED_TRANSITIONS,
  assertValidOrderTransition,
  canTransitionOrderStatus,
} from "@/lib/state-machine/order-state";

describe("Order State Machine (order-state.ts)", () => {
  it("allows every valid transition defined in ORDER_ALLOWED_TRANSITIONS", () => {
    const validPairs: Array<[OrderStatus, OrderStatus]> = [
      [OrderStatus.PENDING, OrderStatus.CONFIRMED],
      [OrderStatus.PENDING, OrderStatus.CANCELLED],
      [OrderStatus.CONFIRMED, OrderStatus.SHIPPING],
      [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      [OrderStatus.SHIPPING, OrderStatus.COMPLETED],
    ];

    for (const [from, to] of validPairs) {
      expect(canTransitionOrderStatus(from, to)).toBe(true);
      expect(() => assertValidOrderTransition(from, to)).not.toThrow();
    }
  });

  it("blocks every invalid transition and throws INVALID_STATE_TRANSITION (409)", () => {
    const allStatuses = Object.values(OrderStatus);

    for (const from of allStatuses) {
      const allowed = ORDER_ALLOWED_TRANSITIONS[from];
      for (const to of allStatuses) {
        if (allowed.includes(to)) continue;

        expect(canTransitionOrderStatus(from, to)).toBe(false);

        try {
          assertValidOrderTransition(from, to);
          throw new Error(`Expected transition ${from} -> ${to} to fail`);
        } catch (error) {
          expect(error).toBeInstanceOf(AppError);
          const appError = error as AppError;
          expect(appError.code).toBe("INVALID_STATE_TRANSITION");
          expect(appError.statusCode).toBe(409);
        }
      }
    }
  });
});
