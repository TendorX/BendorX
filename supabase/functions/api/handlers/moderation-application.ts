// deno-lint-ignore-file no-explicit-any

import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import { sendCategorySubscriptionNotifications } from "./category-subscription-notifications.ts";
import type { ModerationContext } from "./moderation-context.ts";

/** Рассмотрение новых заявок на публикацию сообществ. */
export async function handleModerationApplicationAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, cacheTelegramProfilePhoto }: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "moderate": {
      const applicationId = positiveInteger(body.id);
      const moderationStatus = cleanText(body.status, 12).toLowerCase();
      const moderationReason = cleanText(body.reason, 300);

      await rpc("tx_moderate", {
        p_actor: tid,
        p_id: applicationId,
        p_status: moderationStatus,
        p_reason: moderationReason,
      });

      if (moderationStatus === "approved") {
        await sendCategorySubscriptionNotifications(db, verifiedBotToken, applicationId);
      }

      // После успешного решения модерации уведомляем владельца публикации
      // в личные сообщения. Недоступность Telegram-уведомления не отменяет решение.
      if (["approved", "rejected"].includes(moderationStatus)) {
        try {
          const [{ data: moderatedCommunity, error: communityError },
            { data: moderatorProfile, error: moderatorError }] = await Promise.all([
            db.from("communities")
              .select("id,title,username,kind,owner_tid")
              .eq("id", applicationId)
              .maybeSingle(),
            db.from("profiles")
              .select("role")
              .eq("tid", tid)
              .maybeSingle(),
          ]);

          if (communityError || !moderatedCommunity) {
            console.error("Moderation notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
          } else {
            if (moderatorError) {
              console.warn("Moderation notification: moderator profile unavailable", moderatorError.code);
            }
            const kindLabel = moderatedCommunity.kind === "bot" ? "бот" : moderatedCommunity.kind === "channel" ? "канал" : "группу / чат";
            const publicationTitle = cleanText(moderatedCommunity.title, 80);
            const publicationLink = cleanText(moderatedCommunity.username, 40);
            const ownerTid = Number(moderatedCommunity.owner_tid);

            if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
              const userMessage = moderationStatus === "approved"
                ? [
                    "🎉 Ваша публикация одобрена!",
                    "",
                    `Ваш ${kindLabel} «${publicationTitle}» успешно прошёл модерацию и теперь доступен в каталоге Bendor-X.`,
                    publicationLink ? `Открыть: https://t.me/${publicationLink.replace(/^@/, "")}` : "",
                    "",
                    "Спасибо, что развиваетесь вместе с нами! 🚀",
                  ].filter(Boolean).join("\n")
                : [
                    "❌ Ваша публикация отклонена",
                    "",
                    `К сожалению, ${kindLabel} «${publicationTitle}» не прошёл модерацию.`,
                    "",
                    `Причина: ${moderationReason || "не указана"}`,
                    "",
                    "Исправьте замечания и отправьте публикацию повторно.",
                  ].join("\n");

              const userTelegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: ownerTid,
                  text: userMessage,
                  disable_web_page_preview: true,
                }),
              });
              const userTelegramResult = await userTelegramResponse.json().catch(() => null);
              if (!userTelegramResponse.ok || userTelegramResult?.ok !== true) {
                console.warn("Publication owner Telegram notification failed", {
                  error_code: userTelegramResult?.error_code ?? userTelegramResponse.status,
                  owner_tid: ownerTid,
                });
              }
            } else {
              console.warn("Publication owner Telegram notification skipped: owner_tid is missing", applicationId);
            }

            // Сохраняем существующее уведомление в закрытый чат администраторов.
            const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
            if (adminChatId) {
              const role = String(moderatorProfile?.role || "").toLowerCase();
              const roleLabel = ["master_admin", "admin", "administrator"].includes(role)
                ? "администратор"
                : "модератор";
              const moderatorLabel = [
                displayName,
                user.username ? `@${cleanText(user.username, 32)}` : "",
              ].filter(Boolean).join(" ");
              const adminMessage = moderationStatus === "approved"
                ? [
                    "✅ Заявка одобрена",
                    "",
                    `Заявка №: ${moderatedCommunity.id}`,
                    `Название: ${publicationTitle}`,
                    `Тип: ${kindLabel}`,
                    `Одобрил: ${roleLabel} ${moderatorLabel}`,
                  ].join("\n")
                : [
                    "❌ Заявка отклонена",
                    "",
                    `Заявка №: ${moderatedCommunity.id}`,
                    `Название: ${publicationTitle}`,
                    `Тип: ${kindLabel}`,
                    `Отклонил: ${roleLabel} ${moderatorLabel}`,
                    `Причина: ${moderationReason || "не указана"}`,
                  ].join("\n");

              const adminTelegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: adminChatId,
                  text: adminMessage,
                  disable_web_page_preview: true,
                }),
              });
              const adminTelegramResult = await adminTelegramResponse.json().catch(() => null);
              if (!adminTelegramResponse.ok || adminTelegramResult?.ok !== true) {
                console.error("Moderation admin Telegram notification failed", {
                  status: adminTelegramResponse.status,
                  errorCode: adminTelegramResult?.error_code ?? null,
                  description: adminTelegramResult?.description ?? null,
                });
              }
            } else {
              console.error("[ADMIN REPORT NOT SENT] BENDORX_ADMIN_CHAT_ID is missing", { event: "publication_moderated" });
            }
          }
        } catch (notificationError) {
          console.error("Moderation Telegram notification failed", notificationError);
        }
      }

      data = true;
      break;
    }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
