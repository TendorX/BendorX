// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { validateCategoryKind } from "./category-kind-validation.js";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { ModerationContext } from "./moderation-context.ts";

/** Рассмотрение изменений профилей сообществ. */
export async function handleModerationEditAction(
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
      let revisionLookupFailed = false;
      try {
        const { data: revisionRow, error: revisionError } = await db
          .from("community_edit_revisions")
          .select("community_id,payload")
          .eq("id", revisionId)
          .maybeSingle();
        if (revisionError) {
          revisionLookupFailed = true;
          console.warn("Edit report revision lookup failed", revisionError.code);
        } else if (revisionRow) {
          proposedEdit = revisionRow.payload ?? null;
          try {
            const { data: originalCommunity, error: originalError } = await db
              .from("communities")
              .select("id,title,description,kind,category_ids,avatar_path,website_url")
              .eq("id", revisionRow.community_id)
              .maybeSingle();
            if (originalError) console.warn("Edit report original community lookup failed", originalError.code);
            beforeEdit = originalCommunity;
          } catch (originalLookupError) {
            console.warn("Edit report original community lookup failed", originalLookupError);
          }
        }
      } catch (diffLookupError) {
        revisionLookupFailed = true;
        console.warn("Edit report diff lookup failed", diffLookupError);
      }

      // Старые pending-редакции могли быть созданы до серверной проверки типа категорий.
      // Не разрешаем применить их, пока payload не проверен повторно перед approval.
      if (moderationStatus === "approved") {
        if (revisionLookupFailed) {
          throw new ApiError(500, "Не удалось проверить редакцию перед одобрением. Попробуй ещё раз.");
        }
        if (!proposedEdit) {
          throw new ApiError(409, "Редакция уже обработана или не найдена. Обнови очередь.");
        }
        const rawCategoryIds = Array.isArray(proposedEdit.category_ids)
          ? proposedEdit.category_ids.map((value: unknown) => positiveInteger(value)).filter(Boolean)
          : [];
        const categories = rawCategoryIds as number[];
        const proposedKind = cleanText(proposedEdit.kind, 12);
        if (
          !["channel", "group", "supergroup", "bot"].includes(proposedKind) ||
          !Array.isArray(proposedEdit.category_ids) ||
          rawCategoryIds.length !== proposedEdit.category_ids.length ||
          new Set(categories).size !== categories.length ||
          categories.length < 1 ||
          categories.length > 3
        ) {
          throw new ApiError(409, "В редакции некорректный тип или набор категорий. Попроси владельца отправить изменения повторно.");
        }
        const categoryValidation = await validateCategoryKind(db, categories, proposedKind);
        if (categoryValidation.error) {
          console.error("Moderation edit category validation failed:", categoryValidation.error.code || "UNKNOWN");
          throw new ApiError(500, "Не удалось проверить категории редакции. Попробуй ещё раз.");
        }
        if (!categoryValidation.valid) {
          throw new ApiError(409, "Категории в редакции не соответствуют типу сообщества. Попроси владельца отправить изменения повторно.");
        }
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
            const proposedAvatarPath = Object.prototype.hasOwnProperty.call(proposedEdit, "avatar_path")
              ? proposedEdit.avatar_path
              : beforeEdit.avatar_path;
            const proposedWebsiteUrl = Object.prototype.hasOwnProperty.call(proposedEdit, "website_url")
              ? proposedEdit.website_url
              : beforeEdit.website_url;
            if (String(beforeEdit.avatar_path ?? "") !== String(proposedAvatarPath ?? "")) changedFields.push("аватар");
            if (String(beforeEdit.website_url ?? "") !== String(proposedWebsiteUrl ?? "")) changedFields.push("ссылка на сайт");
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
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
