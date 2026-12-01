// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, cleanWebsiteUrl, positiveInteger } from "../../_shared/validation.ts";

type CommunityAdminContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
  displayName: string;
  user: any;
  verifiedBotToken: string;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
  getAdminActorLabel: () => Promise<{ role: string; label: string }>;
};

/** Административные действия над сообществами и история управления. */
export async function handleCommunityAdminAction(
  action: string,
  {
    db, tid, body, rpc, displayName, user, verifiedBotToken,
    sendAdminReport, getAdminActorLabel,
  }: CommunityAdminContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      case "admin_set_owner_verified": {
        const communityId = positiveInteger(body.id);
        const verified = body.verified === true;
        const { data: actor, error: actorError } = await db.from("profiles")
          .select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) {
          throw new ApiError(403, "Изменять подтверждение владельца может только администратор.");
        }
        const { data: community, error: updateError } = await db.from("communities")
          .update({ owner_verified: verified })
          .eq("id", communityId)
          .select("id,owner_verified")
          .maybeSingle();
        if (updateError || !community) throw new ApiError(updateError ? 500 : 404, "Не удалось изменить подтверждение владельца.");
        const { error: auditError } = await db.from("audit_log").insert({
          actor_tid: tid,
          action: verified ? "community_owner_verified" : "community_owner_unverified",
          target: "community:" + communityId,
          details: { source: "admin_panel" },
        });
        if (auditError) console.warn("Owner verification audit failed:", auditError.code);
        data = { id: community.id, owner_verified: Boolean(community.owner_verified) };
        break;
      }

      case "admin_community_insights": {
        const communityId = positiveInteger(body.id);
        const { data: actor, error: actorError } = await db.from("profiles")
          .select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) {
          throw new ApiError(403, "Недостаточно прав");
        }
        const [{ data: community, error: communityError },
          { count: clicksAll, error: clicksAllError },
          { count: clicksWeek, error: clicksWeekError },
          { count: votesAll, error: votesError },
          { count: reportsCount, error: reportsError },
          { data: auditRows, error: auditError }] = await Promise.all([
          db.from("communities").select("id,clicks").eq("id", communityId).maybeSingle(),
          db.from("community_click_events").select("id", { count: "exact", head: true }).eq("community_id", communityId),
          db.from("community_click_events").select("id", { count: "exact", head: true }).eq("community_id", communityId).gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
          db.from("votes").select("community_id", { count: "exact", head: true }).eq("community_id", communityId).eq("valid", true),
          db.from("community_reports").select("id", { count: "exact", head: true }).eq("community_id", communityId),
          db.from("audit_log").select("id,action,details,created_at,actor_tid").eq("target", "community:" + communityId).order("id", { ascending: false }).limit(12),
        ]);
        if (communityError || !community) throw new ApiError(404, "Сообщество не найдено");
        if (clicksAllError || clicksWeekError || votesError) throw new ApiError(500, "Не удалось загрузить статистику сообщества");
        if (reportsError && reportsError.code !== "42P01") console.warn("Community reports count unavailable:", reportsError.code);
        if (auditError) console.warn("Community audit history unavailable:", auditError.code);
        const rows = auditRows ?? [];
        const actorIds = [...new Set(rows.map((row: any) => Number(row.actor_tid)).filter((value: number) => Number.isSafeInteger(value) && value > 0))];
        const { data: actorProfiles } = actorIds.length
          ? await db.from("profiles").select("tid,name,username,role").in("tid", actorIds)
          : { data: [] };
        const profileMap = new Map((actorProfiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
        const actionLabels: Record<string, string> = {
          community_frozen: "Сообщество заморожено",
          community_archived: "Сообщество перемещено в архив",
          community_restored: "Сообщество восстановлено",
          community_permanently_purged: "Сообщество удалено окончательно",
          community_admin_edit: "Администратор изменил профиль",
          community_edit_submit: "Отправлено изменение профиля",
          community_edit_approved: "Изменения профиля одобрены",
          community_edit_rejected: "Изменения профиля отклонены",
          community_owner_verified: "Владелец сообщества подтверждён",
          community_owner_unverified: "Подтверждение владельца отключено",
        };
        data = {
          clicks_all: Number(clicksAll ?? community.clicks ?? 0),
          clicks_week: Number(clicksWeek ?? 0),
          votes_all: Number(votesAll ?? 0),
          reports_count: Number(reportsCount ?? 0),
          history: rows.map((row: any) => {
            const profile: any = profileMap.get(Number(row.actor_tid));
            const details = row.details && typeof row.details === "object" ? row.details : {};
            const actorName = profile?.name || (profile?.username ? "@" + profile.username : "");
            const actorRole = profile?.role === "master_admin" ? "главный администратор"
              : profile?.role === "moderator" ? "модератор" : "администратор";
            const label = row.action === "admin_submit_approved"
              ? (actorName ? actorRole.charAt(0).toLocaleUpperCase("ru-RU") + actorRole.slice(1) + " " + actorName + " одобрил заявку"
                : "Администратор одобрил заявку")
              : actionLabels[row.action] || cleanText(row.action, 80);
            return {
              id: row.id,
              label,
              at: row.created_at,
              actor: row.action === "admin_submit_approved" ? "" : actorName || profile?.role || "",
              reason: cleanText(details.reason || "", 300),
            };
          }),
        };
        break;
      }

      case "admin_edit_community": {
        const communityId = positiveInteger(body.id);
        const title = cleanText(body.title, 80).trim();
        const description = cleanText(body.description, 500).trim();
        const kind = cleanText(body.kind, 20);
        const reason = cleanText(body.reason, 500).trim();
        const categories = Array.isArray(body.categories) ? [...new Set(body.categories.map((value: unknown) => positiveInteger(value)).filter(Boolean))] : [];
        if (title.length < 2) throw new ApiError(400, "Название должно содержать минимум 2 символа.");
        if (reason.length < 3) throw new ApiError(400, "Укажи причину административного изменения.");
        if (!["channel", "group", "supergroup"].includes(kind)) throw new ApiError(400, "Некорректный тип сообщества.");
        if (categories.length < 1 || categories.length > 3) throw new ApiError(400, "Выбери от 1 до 3 категорий.");
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned,name,username").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) throw new ApiError(403, "Недостаточно прав");
        const { data: current, error: currentError } = await db.from("communities")
          .select("id,title,description,kind,category_id,category_ids,avatar_path,username,link,website_url,status,deleted_at")
          .eq("id", communityId).maybeSingle();
        if (currentError || !current) throw new ApiError(404, "Сообщество не найдено");
        if (current.deleted_at || current.status === "deleted") throw new ApiError(400, "Сначала восстанови сообщество из архива.");
        const { data: validCategories, error: categoriesError } = await db.from("categories").select("id").in("id", categories).eq("active", true);
        if (categoriesError || (validCategories ?? []).length !== categories.length) throw new ApiError(400, "Выбрана недействующая категория.");
        const avatarPath = body.avatar_path === undefined ? current.avatar_path : (String(body.avatar_path || "").trim() || null);
        if (avatarPath && avatarPath !== current.avatar_path && !new RegExp("^a/" + tid + "/[0-9a-f-]{36}\\.jpg$", "i").test(avatarPath)) {
          throw new ApiError(400, "Некорректный путь фотографии.");
        }
        const changes = {
          title, description, kind,
          category_id: categories[0],
          category_ids: categories,
          avatar_path: avatarPath,
          website_url: cleanWebsiteUrl(body.website_url),
        };
        const { data: updatedCommunity, error: updateError } = await db.from("communities")
          .update(changes)
          .eq("id", communityId)
          .is("deleted_at", null)
          .select("id,title,description,kind,category_id,category_ids,avatar_path,website_url")
          .maybeSingle();
        if (updateError || !updatedCommunity) {
          console.error("Admin community edit was not confirmed:", {
            communityId,
            code: updateError?.code ?? null,
            message: updateError?.message ?? "NO_ROW_UPDATED",
          });
          throw new ApiError(updateError ? 500 : 409, "Изменения не сохранены. Сообщество не было обновлено — отчёт не отправлен.");
        }
        const changedFields = Object.keys(changes).filter((key) => {
          const before = (current as any)[key];
          const after = (updatedCommunity as any)[key];
          if (Array.isArray(before) || Array.isArray(after)) return JSON.stringify(before ?? []) !== JSON.stringify(after ?? []);
          return String(before ?? "") !== String(after ?? "");
        });
        if (!changedFields.length) {
          throw new ApiError(409, "Введённые данные совпадают с текущими. Ничего не изменено, отчёт не отправлен.");
        }
        const { error: auditError } = await db.from("audit_log").insert({
          actor_tid: tid,
          action: "community_admin_edit",
          target: "community:" + communityId,
          details: { title, reason, changed_fields: changedFields },
        });
        if (auditError) console.error("Admin community edit audit write failed:", auditError.code);
        const actorName = cleanText(actor.name || actor.username || String(tid), 80);
        const communityLink = current.username ? "https://t.me/" + cleanText(current.username, 40).replace(/^@/, "") : cleanText(current.link, 200);
        const changedFieldLabels: Record<string, string> = {
          title: "название",
          description: "описание",
          kind: "тип сообщества",
          category_id: "категория",
          category_ids: "категории",
          avatar_path: "фотография",
        };
        const changedSummary = [...new Set(changedFields.map((field) => changedFieldLabels[field] || field))];
        await sendAdminReport("community_admin_edit", [
          "✏️ Администратор изменил профиль сообщества",
          "",
          "Сообщество: " + title,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "Изменено: " + (changedSummary.length ? changedSummary.join(", ") : "проверка и сохранение профиля"),
          "Причина: " + reason,
          "",
          "Кто выполнил: " + actor.role + " " + actorName,
          "Telegram ID: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));
        data = { ...updatedCommunity, id: communityId };
        break;
      }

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
      case "admin_list": {
        const [activeCommunities, deletedCommunities] = await Promise.all([
          rpc("tx_admin_communities", { p_actor: tid, p_deleted: false }),
          rpc("tx_admin_communities", { p_actor: tid, p_deleted: true }),
        ]) as [Array<Record<string, any>>, Array<Record<string, any>>];
        data = [...(activeCommunities ?? []), ...(deletedCommunities ?? [])].sort((a, b) => {
          const priority = (item: Record<string, any>) =>
            item.status === "frozen" || item.status === "deleted" || Boolean(item.deleted_at) ? 0 : 1;
          const priorityDiff = priority(a) - priority(b);
          if (priorityDiff) return priorityDiff;
          const time = (item: Record<string, any>) =>
            Date.parse(item.admin_action_at || item.deleted_at || item.created_at || "") || 0;
          return time(b) - time(a) || Number(b.id) - Number(a.id);
        });
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
