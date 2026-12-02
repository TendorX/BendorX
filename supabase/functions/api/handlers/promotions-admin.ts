// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { positiveInteger } from "../../_shared/validation.ts";
import { expirePromotionRecords } from "./promotions-expiry.ts";

type PromotionAdminContext = {
  db: any;
  tid: number;
  rpc: (...args: any[]) => Promise<any>;
  body: any;
  getAdminActorLabel: () => Promise<{ role: string; label: string }>;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
};

/** Административное управление рекламными размещениями. */
export async function handlePromotionAdminAction(
  action: string,
  { db, tid, body, rpc, getAdminActorLabel, sendAdminReport }: PromotionAdminContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      // Управление платными и административными размещениями.
      case "promotion_admin_list": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) throw new ApiError(403, "Доступно только администраторам.");
        const now = new Date().toISOString();
        await expirePromotionRecords(db, now);
        const { data: rows, error } = await db.from("promotions")
          .select("id,community_id,telegram_user_id,duration_days,stars_amount,status,created_at,paid_at,starts_at,ends_at,slot_number,channel_title,channel_username,channel_link,allow_paid_replacement,preempted_by_promotion_id,return_slot_number,preempted_at,community:communities(id,title,username,link,website_url,description,kind,avatar_path,card_theme,card_emoji,card_frame,clicks,status,deleted_at)")
          .order("created_at", { ascending: false }).limit(100);
        if (error) throw new ApiError(500, "Не удалось загрузить управление баннерами.");
        data = rows ?? [];
        break;
      }
      case "promotion_admin_create": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) throw new ApiError(403, "Добавлять баннеры могут только администраторы.");
        await expirePromotionRecords(db);
        const communityId = positiveInteger(body.community_id);
        const durationDays = Number(body.duration_days);
        if (![0, 1, 3, 7].includes(durationDays)) throw new ApiError(400, "Выберите срок 1, 3, 7 дней или навсегда.");
        data = await rpc("tx_admin_create_promotion", {
          p_actor: tid,
          p_community_id: communityId,
          p_duration_days: durationDays,
          p_allow_paid_replacement: body.allow_paid_replacement === true,
          p_invoice_payload: "bendorx_admin_manual_" + crypto.randomUUID(),
        });
        break;
      }
      case "promotion_admin_update": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) throw new ApiError(403, "Редактировать баннеры могут только администраторы.");
        await expirePromotionRecords(db);
        const promotionId = positiveInteger(body.id);
        const adjustDays = Number(body.adjust_days ?? 0);
        const forever = body.forever === true;
        const setDurationDays = Number(body.set_duration_days ?? 7);
        if (!Number.isInteger(adjustDays) || adjustDays < -3650 || adjustDays > 3650) throw new ApiError(400, "Корректировка должна быть целым числом от −3650 до 3650 дней.");
        if (!Number.isInteger(setDurationDays) || setDurationDays < 1 || setDurationDays > 3650) throw new ApiError(400, "Новый срок должен быть от 1 до 3650 дней.");
        const { data: current, error: currentError } = await db.from("promotions")
          .select("id,starts_at,ends_at,duration_days,status").eq("id", promotionId).maybeSingle();
        if (currentError || !current || current.status !== "active") throw new ApiError(404, "Активное размещение не найдено.");
        const now = new Date();
        const startsAt = current.starts_at || now.toISOString();
        let nextEndsAt: string | null = null;
        let nextDurationDays = 0;
        if (!forever) {
          const baseEnd = current.ends_at ? new Date(current.ends_at).getTime() : now.getTime() + setDurationDays * 86400000;
          const nextEnd = current.ends_at ? baseEnd + adjustDays * 86400000 : baseEnd;
          if (!Number.isFinite(nextEnd) || nextEnd <= now.getTime()) {
            throw new ApiError(400, "После вычитания дней срок размещения закончится. Уменьшите корректировку.");
          }
          nextEndsAt = new Date(nextEnd).toISOString();
          nextDurationDays = Math.max(1, Math.ceil((nextEnd - new Date(startsAt).getTime()) / 86400000));
        }
        data = await rpc("tx_admin_update_promotion", {
          p_actor: tid,
          p_promotion_id: promotionId,
          p_expected_duration_days: current.duration_days,
          p_expected_ends_at: current.ends_at,
          p_next_duration_days: nextDurationDays,
          p_next_ends_at: nextEndsAt,
        });
        break;
      }

      case "promotion_remove": {
        const promotionId = positiveInteger(body.id);
        const actor = await getAdminActorLabel();
        const target = await rpc("tx_admin_remove_promotion", {
          p_actor: tid,
          p_promotion_id: promotionId,
        });
        if (!target?.id) throw new ApiError(500, "Не удалось подтвердить удаление размещения.");
        if (target.channel_avatar_path) {
          const { error: mediaError } = await db.storage.from("community-media").remove([target.channel_avatar_path]);
          if (mediaError) console.error("Promotion avatar cleanup failed:", mediaError.message);
        }
        await sendAdminReport("promotion_removed", [
          "🧹 Рекламное размещение удалено из баннера",
          "",
          "Размещение №: " + promotionId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));
        data = true;
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
