// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { CommunityAdminContext } from "./community-admin-context.ts";

/** Заморозка, архивирование, окончательное удаление и восстановление сообществ. */
export async function handleCommunityAdminStatusAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, sendAdminReport, getAdminActorLabel }: CommunityAdminContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "admin_freeze": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину заморозки (минимум 3 символа).");
        const frozen = await rpc("tx_admin_freeze_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        }) as Record<string, any>;
        const [{ data: community }, actor] = await Promise.all([
          db.from("communities").select("id,title,username,link,kind").eq("id", communityId).maybeSingle(),
          getAdminActorLabel(),
        ]);
        const communityTitle = cleanText(frozen?.title || community?.title, 100) || "Сообщество";
        const username = cleanText(community?.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : cleanText(community?.link, 200);
        const kindLabel = community?.kind === "channel" ? "Канал" : community?.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
        await sendAdminReport("community_frozen", [
          "🧊 Сообщество заморожено",
          "",
          "Сообщество: " + communityTitle,
          "Тип: " + kindLabel,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Причина: " + reason,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          "Статус: заморожено и скрыто из каталога",
        ].join("\n"));
        data = true;
        break;
      }

      case "admin_delete": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину удаления (минимум 3 символа).");
        const { data: communityBeforeDelete } = await db.from("communities")
          .select("id,title,username,link,kind").eq("id", communityId).maybeSingle();
        const deleted = await rpc("tx_admin_delete_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        }) as Record<string, any>;
        const actor = await getAdminActorLabel();
        const communityTitle = cleanText(deleted?.title || communityBeforeDelete?.title, 100) || "Сообщество";
        const username = cleanText(communityBeforeDelete?.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : cleanText(communityBeforeDelete?.link, 200);
        const kindLabel = communityBeforeDelete?.kind === "channel" ? "Канал" : communityBeforeDelete?.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
        await sendAdminReport("community_archived", [
          "🗑 Сообщество перемещено в архив",
          "",
          "Сообщество: " + communityTitle,
          "Тип: " + kindLabel,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Причина: " + reason,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          "Статус: архивировано; доступно для восстановления",
        ].join("\n"));
        // Архивирование сохраняет медиа для возможного восстановления.
        data = true;
        break;
      }

      case "admin_purge": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину окончательного удаления (минимум 3 символа).");
        const purged = await rpc("tx_admin_purge_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        }) as Record<string, any>;
        if (purged?.avatar_path) {
          const { error: mediaError } = await db.storage.from("community-media").remove([purged.avatar_path]);
          if (mediaError) console.error("Community avatar cleanup after permanent purge failed:", mediaError.message);
        }
        const actor = await getAdminActorLabel();
        const communityTitle = cleanText(purged?.title, 100) || "Сообщество";
        const username = cleanText(purged?.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : "";
        await sendAdminReport("community_permanently_purged", [
          "❌ Сообщество удалено окончательно",
          "",
          "Сообщество: " + communityTitle,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Причина: " + reason,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          "Статус: удалено без возможности восстановления",
        ].join("\n"));
        data = true;
        break;
      }

      case "admin_restore": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину восстановления (минимум 3 символа).");

        // Сначала выполняем восстановление. Уведомление отправляется отдельно
        // и не отменяет успешное действие, если Telegram временно недоступен.
        await rpc("tx_admin_restore_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        });

        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const [{ data: restoredCommunity, error: communityError },
              { data: restorerProfile, error: profileError }] = await Promise.all([
              db.from("communities")
                .select("id,title,username,link,kind")
                .eq("id", communityId)
                .maybeSingle(),
              db.from("profiles")
                .select("name,username,role")
                .eq("tid", tid)
                .maybeSingle(),
            ]);

            if (communityError || !restoredCommunity) {
              console.error("Community restore notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
            } else {
              if (profileError) {
                console.warn("Community restore notification: restorer profile lookup failed", profileError.code);
              }

              const role = String(restorerProfile?.role || "").toLowerCase();
              const roleLabel = role === "master_admin" ? "главный администратор"
                : ["admin", "administrator"].includes(role) ? "администратор"
                : "модератор";
              const restorerName = cleanText(restorerProfile?.name || displayName, 80);
              const restorerUsername = cleanText(restorerProfile?.username || user.username || "", 32).replace(/^@/, "");
              const restorerLabel = [restorerName, restorerUsername ? "@" + restorerUsername : ""]
                .filter(Boolean).join(" ");
              const communityTitle = cleanText(restoredCommunity.title, 100) || "Без названия";
              const communityUsername = cleanText(restoredCommunity.username, 40).replace(/^@/, "");
              const communityLink = communityUsername
                ? "https://t.me/" + communityUsername
                : cleanText(restoredCommunity.link, 200);
              const kindLabel = restoredCommunity.kind === "channel" ? "Канал"
                : restoredCommunity.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
              const message = [
                "♻️ Сообщество восстановлено",
                "",
                "Сообщество: " + communityTitle,
                "Тип: " + kindLabel,
                ...(communityLink ? ["Ссылка: " + communityLink] : []),
                "ID сообщества: " + restoredCommunity.id,
                "",
                "Кто восстановил: " + (restorerLabel || "Администратор"),
                "Роль: " + roleLabel,
                "Telegram ID: " + tid,
                "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
                "Причина: " + reason,
                "",
                "Статус: Сообщество восстановлено",
              ].join("\n");

              const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: adminChatId,
                  text: message,
                  disable_web_page_preview: true,
                }),
              });
              const telegramResult = await telegramResponse.json().catch(() => null);
              if (!telegramResponse.ok || telegramResult?.ok !== true) {
                console.error("Community restore Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
              }
            }
          } catch (notificationError) {
            console.error("Community restore Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; community restore notification is disabled");
        }

        data = true;
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
