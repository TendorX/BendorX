// deno-lint-ignore-file no-explicit-any

import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { ModerationContext } from "./moderation-context.ts";

/** Решения по публикациям и изменениям профиля. */
export async function handleModerationSubmissionsAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, cacheTelegramProfilePhoto }: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
    case "moderate_edit": {
      const revisionId = positiveInteger(body.revision_id);
      const moderationStatus = cleanText(body.status, 12).toLowerCase();
      const moderationReason = cleanText(body.reason, 300);

      // Сравниваем исходный профиль с заявленной редакцией до применения решения.
      let beforeEdit: any = null;
      let proposedEdit: any = null;
      try {
        const { data: revisionRow, error: revisionError } = await db
          .from("community_edit_revisions")
          .select("community_id,payload")
          .eq("id", revisionId)
          .maybeSingle();
        if (revisionError) console.warn("Edit report revision lookup failed", revisionError.code);
        if (revisionRow) {
          proposedEdit = revisionRow.payload ?? null;
          const { data: originalCommunity, error: originalError } = await db
            .from("communities")
            .select("id,title,description,kind,category_ids,avatar_path")
            .eq("id", revisionRow.community_id)
            .maybeSingle();
          if (originalError) console.warn("Edit report original community lookup failed", originalError.code);
          beforeEdit = originalCommunity;
        }
      } catch (diffLookupError) {
        console.warn("Edit report diff lookup failed", diffLookupError);
      }

      const result = await rpc("tx_review_community_edit", {
        p_actor: tid,
        p_revision_id: revisionId,
        p_status: moderationStatus,
        p_reason: moderationReason,
      }) as any;

      const ownerTid = Number(result?.owner_tid);
      const communityId = Number(result?.community_id);
      let community: any = null;
      let moderatorProfile: any = null;
      try {
        const [communityResult, moderatorResult] = await Promise.all([
          Number.isSafeInteger(communityId) && communityId > 0
            ? db.from("communities").select("id,title,username,link,kind").eq("id", communityId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          db.from("profiles").select("role").eq("tid", tid).maybeSingle(),
        ]);
        community = communityResult.data;
        moderatorProfile = moderatorResult.data;
        if (communityResult.error) console.warn("Edit moderation community lookup failed", communityResult.error.code);
        if (moderatorResult.error) console.warn("Edit moderation staff lookup failed", moderatorResult.error.code);
      } catch (lookupError) {
        console.warn("Edit moderation notification lookup failed", lookupError);
      }

      if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
        const title = cleanText(result?.title || community?.title || "вашего сообщества", 80);
        const message = moderationStatus === "approved"
          ? [
              "✅ Изменения профиля одобрены!",
              "",
              `Изменения сообщества «${title}» прошли модерацию и опубликованы в каталоге BendorX.`,
            ].join("\n")
          : [
              "❌ Изменения профиля отклонены",
              "",
              `Изменения сообщества «${title}» не прошли модерацию.`,
              "",
              `Причина: ${moderationReason || "не указана"}`,
              "",
              "Исправьте замечания и отправьте изменения повторно."
            ].join("\n");
        try {
          const response = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: ownerTid, text: message, disable_web_page_preview: true }),
          });
          const telegramResult = await response.json().catch(() => null);
          if (!response.ok || telegramResult?.ok !== true) {
            console.warn("Community edit owner notification failed", telegramResult?.error_code ?? response.status);
          }
        } catch (notificationError) {
          console.warn("Community edit owner notification failed", notificationError);
        }
      }

      const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
      if (adminChatId && community) {
        try {
          const role = String(moderatorProfile?.role || "").toLowerCase();
          const roleLabel = ["master_admin", "admin", "administrator"].includes(role) ? "администратор" : "модератор";
          const moderatorLabel = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""].filter(Boolean).join(" ");
          const changedFields: string[] = [];
          if (beforeEdit && proposedEdit) {
            if (String(beforeEdit.title ?? "") !== String(proposedEdit.title ?? "")) changedFields.push("название");
            if (String(beforeEdit.description ?? "") !== String(proposedEdit.description ?? "")) changedFields.push("описание");
            if (String(beforeEdit.kind ?? "") !== String(proposedEdit.kind ?? "")) changedFields.push("тип сообщества");
            const oldCategories = [...(beforeEdit.category_ids ?? [])].map(Number).sort((a: number, b: number) => a - b);
            const newCategories = [...(proposedEdit.category_ids ?? [])].map(Number).sort((a: number, b: number) => a - b);
            if (JSON.stringify(oldCategories) !== JSON.stringify(newCategories)) changedFields.push("категории");
            if (String(beforeEdit.avatar_path ?? "") !== String(proposedEdit.avatar_path ?? "")) changedFields.push("аватар");
          }
          const changesLine = changedFields.length
            ? `Изменено: ${changedFields.join(", ")}`
            : "Изменённые поля: не удалось определить";
          const message = moderationStatus === "approved"
            ? [
                "✅ Редакция профиля одобрена",
                "",
                `Сообщество: ${cleanText(community.title, 80)}`,
                changesLine,
                `Сообщество №: ${community.id}`,
                `Одобрил: ${roleLabel} ${moderatorLabel}`,
              ].join("\n")
            : [
                "❌ Редакция профиля отклонена",
                "",
                `Сообщество: ${cleanText(community.title, 80)}`,
                changesLine,
                `Сообщество №: ${community.id}`,
                `Отклонил: ${roleLabel} ${moderatorLabel}`,
                `Причина: ${moderationReason || "не указана"}`,
              ].join("\n");
          const response = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true }),
          });
          const telegramResult = await response.json().catch(() => null);
          if (!response.ok || telegramResult?.ok !== true) {
            console.error("Edit moderation admin Telegram notification failed", telegramResult?.error_code ?? response.status);
          }
        } catch (notificationError) {
          console.error("Edit moderation admin Telegram notification failed", notificationError);
        }
      } else if (!adminChatId) {
        console.warn("BENDORX_ADMIN_CHAT_ID is not configured; edit moderation reports are disabled");
      }

      data = result;
      break;
    }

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
            const kindLabel = moderatedCommunity.kind === "channel" ? "канал" : "группу / чат";
            const publicationTitle = cleanText(moderatedCommunity.title, 80);
            const publicationLink = cleanText(moderatedCommunity.username, 40);
            const ownerTid = Number(moderatedCommunity.owner_tid);

            if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
              const userMessage = moderationStatus === "approved"
                ? [
                    "🎉 Ваша публикация одобрена!",
                    "",
                    `Ваш ${kindLabel} «${publicationTitle}» успешно прошёл модерацию и теперь доступен в каталоге Bender X.`,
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
