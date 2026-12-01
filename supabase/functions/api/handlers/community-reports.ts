// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { ModerationContext } from "./moderation-context.ts";

/** Создание и рассмотрение жалоб на сообщества. */
export async function handleCommunityReportsAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, cacheTelegramProfilePhoto }: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
    case "report_submit": {
      const communityId = positiveInteger(body.community_id);
      const category = cleanText(body.category, 32).toLowerCase();
      const allowedCategories = new Set(["spam", "scam", "impersonation", "dangerous", "harassment", "broken_link", "other"]);
      if (!allowedCategories.has(category)) throw new ApiError(400, "Выбери причину из списка.");
      const description = category === "other" ? cleanText(body.description, 500) : "";
      if (category === "other" && description.length < 3) {
        throw new ApiError(400, "Опиши причину жалобы минимум тремя символами.");
      }

      const { data: community, error: communityError } = await db.from("communities")
        .select("id,title,username,link,status,deleted_at,owner_tid")
        .eq("id", communityId).maybeSingle();
      if (communityError) {
        console.error("Community report target lookup failed", communityError.code);
        throw new ApiError(500, "Не удалось проверить сообщество.");
      }
      if (!community || community.status !== "approved" || community.deleted_at) {
        throw new ApiError(404, "Это сообщество больше недоступно для жалоб.");
      }

      // Ограничиваем поток жалоб до обращения к Telegram API и записи в базу.
      await rpc("tx_rate_limit_consume", {
        p_action: "report_submit",
        p_actor: tid,
        p_limit: 10,
        p_window_seconds: 3600,
      });

      // Обновляем фото отправителя по Telegram ID, подтверждённому подписью initData.
      // Отсутствие фото не блокирует отправку жалобы.
      await cacheTelegramProfilePhoto(tid);

      const { data: report, error: reportError } = await db.from("community_reports")
        .insert({ community_id: communityId, reporter_tid: tid, category, description })
        .select("id,created_at").single();
      if (reportError) {
        if (reportError.code === "23505") throw new ApiError(409, "Ты уже отправил жалобу на это сообщество. Она находится на рассмотрении.");
        console.error("Community report insert failed", reportError.code);
        throw new ApiError(500, "Не удалось сохранить жалобу. Попробуй позже.");
      }

      const categoryLabels: Record<string, string> = {
        spam: "Спам и навязчивая реклама",
        scam: "Мошенничество или обман",
        impersonation: "Фейковое сообщество или выдача себя за другое",
        dangerous: "Запрещённый или опасный контент",
        harassment: "Оскорбления и травля",
        broken_link: "Ссылка не работает или ведёт не туда",
        other: "Другая причина",
      };
      const reporterLabel = [displayName, user.username ? "@" + cleanText(user.username, 32) : ""].filter(Boolean).join(" ");
      const communityLink = community.username ? "https://t.me/" + cleanText(community.username, 32) : cleanText(community.link, 200);
      const message = [
        "🚩 Новая жалоба на сообщество",
        "",
        "Жалоба №: " + report.id,
        "Сообщество: " + cleanText(community.title, 80),
        "Ссылка: " + (communityLink || "не указана"),
        "ID сообщества: " + community.id,
        "Причина: " + categoryLabels[category],
        ...(description ? ["Описание: " + description] : []),
        "",
        "Отправитель: " + (reporterLabel || "Пользователь Telegram"),
        "Telegram ID отправителя: " + tid,
        "Дата: " + new Date(report.created_at).toLocaleString("ru-RU", { timeZone: "UTC" }) + " UTC",
        "",
        "Статус: ожидает рассмотрения. Сообщество не изменено.",
      ].join("\n");
      const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
      if (adminChatId) {
        try {
          const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true }),
          });
          const telegramResult = await telegramResponse.json().catch(() => null);
          if (!telegramResponse.ok || telegramResult?.ok !== true) {
            console.error("Community report Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
          }
        } catch (notificationError) {
          console.error("Community report Telegram notification failed", notificationError);
        }
      } else {
        console.warn("BENDORX_ADMIN_CHAT_ID is not configured; community report saved to moderation queue only");
      }
      data = { id: report.id, created_at: report.created_at };
      break;
    }

    case "report_resolve": {
      const reportId = positiveInteger(body.report_id);
      const status = cleanText(body.status, 16).toLowerCase();
      const reviewComment = cleanText(body.comment, 500);
      const action = cleanText(body.community_action || "none", 16).toLowerCase();
      const actionComment = cleanText(body.action_comment, 500);
      if (!["resolved", "dismissed"].includes(status)) throw new ApiError(400, "Некорректный статус жалобы.");
      if (!["none", "freeze", "delete"].includes(action)) throw new ApiError(400, "Некорректное действие с сообществом.");
      if (status === "dismissed" && action !== "none") throw new ApiError(400, "При отклонении жалобы нельзя менять сообщество.");
      if (["freeze", "delete"].includes(action) && actionComment.length < 3) {
        throw new ApiError(400, "Укажи обоснование выбранного действия (минимум 3 символа).");
      }

      const resolved = await rpc("tx_resolve_report", {
        p_actor: tid,
        p_report_id: reportId,
        p_status: status,
        p_comment: reviewComment || null,
        p_action: action,
        p_action_comment: actionComment || null,
      }) as Record<string, any>;

      // Жалоба с действием «Удалить» перемещает сообщество в архив.
      // Фотографию сохраняем для возможного восстановления администратором.

      const categoryLabels: Record<string, string> = {
        spam: "Спам и навязчивая реклама",
        scam: "Мошенничество или обман",
        impersonation: "Фейковое сообщество или выдача себя за другое",
        dangerous: "Запрещённый или опасный контент",
        harassment: "Оскорбления и травля",
        broken_link: "Ссылка не работает или ведёт не туда",
        other: "Другая причина",
      };
      const communityTitle = cleanText(resolved.community_title, 100) || "Сообщество";
      const communityUsername = cleanText(resolved.username, 40).replace(/^@/, "");
      const communityLink = communityUsername ? "https://t.me/" + communityUsername : cleanText(resolved.link, 200);
      const reporterTid = Number(resolved.reporter_tid);
      const moderatorName = cleanText(resolved.actor_name, 80) || "Модератор";
      const moderatorUsername = cleanText(resolved.actor_username, 32).replace(/^@/, "");
      const roleLabel = resolved.actor_role === "master_admin" ? "главный администратор"
        : resolved.actor_role === "admin" ? "администратор" : "модератор";
      const moderatorLabel = [moderatorName, moderatorUsername ? "@" + moderatorUsername : ""].filter(Boolean).join(" ");
      const actionLabels: Record<string, string> = {
        none: "Сообщество оставлено без изменений",
        freeze: "Сообщество временно заморожено и скрыто из каталога",
        delete: "Сообщество перемещено в архив удалённых. Администратор сможет его восстановить",
      };
      const actionLine = status === "resolved" ? actionLabels[action] : "";

      if (Number.isSafeInteger(reporterTid) && reporterTid > 0) {
        const notificationTitle = status === "resolved" ? "Жалоба принята" : "Жалоба отклонена";
        const notificationBody = [
          "Ваша жалоба №" + resolved.id + " на сообщество «" + communityTitle + "» рассмотрена.",
          "Решение: " + (status === "resolved" ? "жалоба принята" : "жалоба отклонена") + ".",
          ...(actionLine ? ["Действие: " + actionLine + "."] : []),
          ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
          ...(reviewComment ? ["Комментарий модератора: " + reviewComment] : []),
        ].join(" ");
        const { error: notificationInsertError } = await db.from("notifications").insert({
          tid: reporterTid, title: notificationTitle, body: notificationBody,
        });
        if (notificationInsertError) console.warn("Community report in-app notification failed", notificationInsertError.code);
      }

      if (Number.isSafeInteger(reporterTid) && reporterTid > 0) {
        const userMessage = [
          "📩 Ваша жалоба рассмотрена", "",
          "Жалоба №: " + resolved.id,
          "Сообщество: " + communityTitle,
          "Решение: " + (status === "resolved" ? "жалоба принята" : "жалоба отклонена"),
          ...(actionLine ? ["Действие: " + actionLine] : []),
          ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
          ...(reviewComment ? ["", "Комментарий модератора: " + reviewComment] : []),
          "", "Спасибо, что помогаете поддерживать порядок в Bender X.",
        ].join("\n");
        try {
          const userResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: reporterTid, text: userMessage, disable_web_page_preview: true }),
          });
          const userResult = await userResponse.json().catch(() => null);
          if (!userResponse.ok || userResult?.ok !== true) {
            console.warn("Community report reporter notification failed", {
              error_code: userResult?.error_code ?? userResponse.status, reporter_tid: reporterTid,
            });
          }
        } catch (notificationError) {
          console.warn("Community report reporter notification failed", notificationError);
        }
      }

      const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
      if (adminChatId) {
        const reporterName = cleanText((await db.from("profiles").select("name").eq("tid", reporterTid).maybeSingle()).data?.name, 80) || "Пользователь Telegram";
        const reporterUsername = "";
        const adminMessage = [
          status === "resolved" ? "✅ Жалоба принята" : "❌ Жалоба отклонена", "",
          "Жалоба №: " + resolved.id,
          "Сообщество: " + communityTitle,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "Категория: " + (categoryLabels[resolved.category] || resolved.category),
          "Отправитель: " + reporterName + (reporterUsername ? " @" + reporterUsername : ""),
          "Telegram ID отправителя: " + reporterTid, "",
          ...(actionLine ? ["Действие: " + actionLine] : []),
          ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
          "Решение принял: " + roleLabel + " " + moderatorLabel,
          ...(reviewComment ? ["Комментарий к жалобе: " + reviewComment] : ["Комментарий к жалобе: не оставлен"]),
          "Дата: " + new Date(resolved.resolved_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow", hour12: false }) + " МСК",
        ].join("\n");
        try {
          const adminResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: adminChatId, text: adminMessage, disable_web_page_preview: true }),
          });
          const adminResult = await adminResponse.json().catch(() => null);
          if (!adminResponse.ok || adminResult?.ok !== true) {
            console.error("Community report resolution admin notification failed", adminResult?.error_code ?? adminResponse.status);
          }
        } catch (notificationError) {
          console.error("Community report resolution admin notification failed", notificationError);
        }
      } else {
        console.warn("BENDORX_ADMIN_CHAT_ID is not configured; report resolution admin notification is disabled");
      }

      data = { id: reportId, status, review_comment: reviewComment, action, action_comment: actionComment };
      break;
    }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
