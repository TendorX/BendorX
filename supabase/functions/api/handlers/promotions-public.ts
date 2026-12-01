// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import { ensureWelcomeWebhook } from "../../_shared/telegram-auth.ts";
import { expirePromotionRecords } from "./promotions-expiry.ts";

type PublicPromotionContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
  verifiedBotToken: string;
};

/** Публичная выдача рекламных мест и создание счёта Telegram Stars. */
export async function handlePublicPromotionAction(
  action: string,
  { db, tid, body, rpc, verifiedBotToken }: PublicPromotionContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      case "active_promotions": {
        const now = new Date().toISOString();
        await expirePromotionRecords(db, now);
        const { data: active, error: activeError } = await db.from("promotions")
          .select("id,community_id,duration_days,slot_number,starts_at,ends_at,stars_amount,channel_title,channel_username,channel_link,channel_description,channel_kind,channel_avatar_path,community:communities(id,title,username,link,website_url,description,kind,avatar_path,card_theme,card_emoji,card_frame,clicks,status,deleted_at)")
          .eq("status", "active")
          .or("ends_at.is.null,ends_at.gt." + now)
          .order("slot_number", { ascending: true }).limit(5);
        if (activeError) {
          console.error("Active promotions lookup failed:", activeError.code);
          throw new ApiError(500, "Не удалось загрузить рекламные размещения");
        }
        // A promotion without its community relation is not eligible for public display.
        // Fail closed: only a present, approved, non-archived community may occupy the banner.
        const invalidPromotions = (active || []).filter((row: any) =>
          !row.community || row.community.status !== "approved" || Boolean(row.community.deleted_at)
        );
        if (invalidPromotions.length) {
          const { error: invalidPromotionError } = await db.from("promotions")
            .update({ status: "expired" }).in("id", invalidPromotions.map((row: any) => row.id)).eq("status", "active");
          if (invalidPromotionError) {
            console.error("Invalid community promotions cleanup failed:", invalidPromotionError.code);
            throw new ApiError(500, "Не удалось обновить недействительные рекламные размещения");
          }
        }
        const visible = (active || []).filter((row: any) =>
          Boolean(row.community) && row.community.status === "approved" && !row.community.deleted_at
        );
        data = visible.slice(0, 5);
        break;
      }

      case "promotion_invoice": {
        await rpc("tx_rate_limit_consume", { p_action: "promotion_invoice", p_actor: tid, p_limit: 5, p_window_seconds: 3600 });
        const durationDays = Number(body.duration_days);
        const prices: Record<number, number> = { 1: 50, 3: 120, 7: 250 };

        if (![1, 3, 7].includes(durationDays)) throw new ApiError(400, "Выберите доступный срок размещения.");
        const nowForSlots = new Date().toISOString();
        await expirePromotionRecords(db, nowForSlots);
        const communityId = positiveInteger(body.community_id);
        const { data: community, error: communityError } = await db.from("communities")
          .select("id,title,owner_tid,status").eq("id", communityId).eq("status", "approved")
          .eq("owner_tid", tid).maybeSingle();
        if (communityError) throw new ApiError(500, "Не удалось проверить сообщество.");
        if (!community) throw new ApiError(403, "Можно продвигать только своё опубликованное сообщество.");

        try { await ensureWelcomeWebhook(verifiedBotToken); }
        catch (webhookError) {
          console.error("Payment webhook setup failed:", webhookError instanceof Error ? webhookError.message : "unknown");
          throw new ApiError(503, "Не удалось подготовить приём оплаты. Попробуйте ещё раз позже.");
        }
        const invoicePayload = "bendorx_promo_" + crypto.randomUUID();
        const starsAmount = prices[durationDays];
        let order: any;
        try {
          order = await rpc("tx_promotion_payment_create", {
            p_community_id: communityId,
            p_tid: tid,
            p_duration_days: durationDays,
            p_stars_amount: starsAmount,
            p_invoice_payload: invoicePayload,
          });
        } catch (orderError) {
          const message = orderError instanceof Error ? orderError.message : "";
          if (message.includes("PROMOTION_SLOTS_FULL")) {
            throw new ApiError(409, "Все пять рекламных мест уже зарезервированы. Попробуйте немного позже.");
          }
          throw orderError;
        }
        if (!order?.id || !Number.isInteger(Number(order.slot_number))) {
          throw new ApiError(500, "Не удалось создать заказ на продвижение.");
        }
        const invoiceResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/createInvoiceLink", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Продвижение в Bendor-X",
            description: "Размещение сообщества «" + cleanText(community.title, 90) + "» на " + durationDays + " дн.",
            payload: invoicePayload, currency: "XTR",
            prices: [{ label: "Продвижение на " + durationDays + " дн.", amount: starsAmount }],
          }),
        });
        const invoiceResult = await invoiceResponse.json().catch(() => null);
        if (!invoiceResponse.ok || invoiceResult?.ok !== true || !invoiceResult?.result) {
          await rpc("tx_promotion_payment_invoice_failed", { p_invoice_payload: invoicePayload });
          console.error("Telegram createInvoiceLink failed:", invoiceResult?.error_code ?? invoiceResponse.status);
          throw new ApiError(502, "Telegram не смог создать счёт. Попробуйте ещё раз.");
        }
        data = { invoice_url: invoiceResult.result, stars: starsAmount, duration_days: durationDays, slot_number: order.slot_number };
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
