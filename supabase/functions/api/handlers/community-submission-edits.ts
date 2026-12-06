// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { validateCategoryKind } from "./category-kind-validation.js";
import { cleanText, cleanWebsiteUrl, positiveInteger } from "../../_shared/validation.ts";

import type { CommunitySubmissionContext } from "./community-submissions-context.ts";

/** Редактирование опубликованных профилей и получение пользовательских редакций. */
export async function handleCommunitySubmissionEditAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken }: CommunitySubmissionContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "submit_edit": {
        const communityId = positiveInteger(body.id);
        const categories: number[] = Array.isArray(body.categories)
          ? [...new Set<number>(body.categories.map((value: unknown) => Number(value)).filter((value: number) => Number.isSafeInteger(value) && value > 0))]
          : [];
        if (categories.length < 1 || categories.length > 3) {
          throw new ApiError(400, "Выбери от 1 до 3 действующих категорий.");
        }
        const current = await rpc("tx_owner_community_edit_detail", { p_tid: tid, p_community_id: communityId }) as any;
        const avatar = typeof body.avatar_path === "string" ? body.avatar_path : "";
        if (avatar && avatar !== current.avatar_path) {
          const prefix = "a/" + tid + "/";
          if (!avatar.startsWith(prefix) || !/^[0-9a-f-]{36}\.jpg$/.test(avatar.slice(prefix.length))) {
            throw new ApiError(400, "Некорректное изображение");
          }
          const filename = avatar.split("/")[2];
          const found: any = await db.storage.from("community-media").list("a/" + tid, { search: filename });
          if (found.error) {
            console.error("Edit avatar lookup failed:", found.error.code);
            throw new ApiError(500, "Не удалось проверить загруженное изображение.");
          }
          if (!found.data?.some((file: any) => file.name === filename)) {
            throw new ApiError(400, "Изображение не загружено, попробуйте ещё раз");
          }
        }
        const submittedEditPayload = {
          title: cleanText(body.title, 80),
          description: cleanText(body.description, 500),
          kind: cleanText(body.kind, 12),
          category_ids: categories,
          avatar_path: avatar || null,
          website_url: cleanWebsiteUrl(body.website_url),
        };
        const categoryValidation = await validateCategoryKind(db, categories, submittedEditPayload.kind);
        if (categoryValidation.error) {
          console.error("Owner edit category type validation failed:", categoryValidation.error.code || "UNKNOWN");
          throw new ApiError(500, "Не удалось проверить категории. Попробуй ещё раз.");
        }
        if (!categoryValidation.valid) {
          throw new ApiError(400, "Категории должны соответствовать выбранному типу публикации.");
        }
        const submission = await rpc("tx_submit_community_edit_with_changes", {
          p_tid: tid,
          p_community_id: communityId,
          p_payload: submittedEditPayload,
        }) as any;
        const revisionId = Number(submission?.revision_id);
        const changedFields = Array.isArray(submission?.changed_fields)
          ? submission.changed_fields.filter((field: unknown): field is string => typeof field === "string")
          : [];
        if (!Number.isSafeInteger(revisionId) || revisionId <= 0) {
          throw new ApiError(500, "Не удалось создать заявку на изменение профиля.");
        }
        // Keep the existing API response contract: callers still receive the numeric revision ID.
        data = revisionId;

        // Отдельно сообщаем модераторам о новой редакции профиля.
        // Ошибка доставки не отменяет успешно созданную заявку.
        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const { data: community, error: communityError } = await db
              .from("communities")
              .select("id,title,description,username,link,kind,owner_tid")
              .eq("id", communityId)
              .eq("owner_tid", tid)
              .maybeSingle();
            if (communityError || !community) {
              console.error("Edit submission admin notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
            } else {
              const ownerLabel = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""].filter(Boolean).join(" ");
              const kindLabel = (value: string) => value === "channel" ? "Канал" : value === "supergroup" ? "Супергруппа" : "Группа / чат";
              const changesLabel = changedFields.length ? changedFields.join(", ") : "изменения профиля";
              const message = [
                "📝 Новая заявка на редактирование профиля",
                "",
                `Пользователь: ${ownerLabel}`,
                `Telegram ID: ${tid}`,
                `Сообщество: ${cleanText(submission.community_title || community.title, 80)}`,
                `Изменено: ${changesLabel}`,
                `Тип сообщества: ${kindLabel(submittedEditPayload.kind)}`,
                `Ссылка: ${cleanText(community.link || community.username, 200)}`,
                `Сообщество №: ${community.id}`,
                `Редакция №: ${revisionId}`,
                "",
                "Статус: ожидает проверки"
              ].join("\n");
              const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true })
              });
              const telegramResult = await telegramResponse.json().catch(() => null);
              if (!telegramResponse.ok || telegramResult?.ok !== true) {
                console.error("Edit submission admin Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
              }
            }
          } catch (notificationError) {
            console.error("Edit submission admin Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; edit notifications are disabled");
        }
        break;
      }

      case "community_edit_detail": {
        data = await rpc("tx_owner_community_edit_detail", {
          p_tid: tid,
          p_community_id: positiveInteger(body.id),
        });
        break;
      }

      case "my_edits": {
        data = await rpc("tx_my_community_edits", { p_tid: tid });
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
