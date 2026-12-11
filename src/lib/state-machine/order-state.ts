import { OrderStatus } from "@prisma/client";
import { AppError } from "@/lib/errors/app-error";

export const ORDER_ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.SHIPPING, OrderStatus.CANCELLED],
  [OrderStatus.SHIPPING]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

/**
 * Checks whether transitioning an order from `from` to `to` is allowed by the state machine.
 */
export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return ORDER_ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Enforces valid order state transitions inside transactional services.
 */
export function assertValidOrderTransition(
  from: OrderStatus,
  to: OrderStatus,
): void {
  if (!canTransitionOrderStatus(from, to)) {
    throw new AppError(
      "INVALID_STATE_TRANSITION",
      409,
      `Không thể chuyển trạng thái đơn hàng từ ${from} sang ${to}.`,
      { from, to },
    );
  }
}
