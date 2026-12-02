import { ApiError } from "../../_shared/http.ts";

/**
 * Expire stale promotion rows before listing or reserving slots.
 * A failed cleanup must fail the calling operation rather than silently
 * leaving expired rows in pending/active state and reserving capacity.
 */
export async function expirePromotionRecords(db: any, now = new Date().toISOString()): Promise<void> {
  const { error: activeError } = await db.from("promotions")
    .update({ status: "expired" })
    .eq("status", "active")
    .not("ends_at", "is", null)
    .lte("ends_at", now);

  if (activeError) {
    console.error("Expired active promotions cleanup failed:", activeError.code);
    throw new ApiError(500, "Не удалось обновить сроки рекламных размещений.");
  }

  const { error: pendingError } = await db.from("promotions")
    .update({ status: "failed" })
    .eq("status", "pending")
    .lte("expires_at", now);

  if (pendingError) {
    console.error("Expired pending promotions cleanup failed:", pendingError.code);
    throw new ApiError(500, "Не удалось обновить просроченные заказы на рекламу.");
  }
}
