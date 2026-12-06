// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { validateCategoryKind } from "./category-kind-validation.js";
import { cleanText, cleanWebsiteUrl, positiveInteger } from "../../_shared/validation.ts";
import { validateCommunityAvatarObject } from "../../_shared/community-avatar.ts";
import type { CommunityAdminContext } from "./community-admin-context.ts";

/** Подтверждение владельцев, аналитика и административное редактирование профиля. */
export async function handleCommunityAdminProfileAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, sendAdminReport, getAdminActorLabel }: CommunityAdminContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "admin_set_owner_verified": {
        const communityId = positiveInteger(body.id);
        const verified = body.verified === true;
        data = await rpc("tx_admin_set_owner_verified", {
          p_actor: tid,
          p_community_id: communityId,
          p_verified: verified,
        });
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
        if (!["channel", "group", "supergroup", "bot"].includes(kind)) throw new ApiError(400, "Некорректный тип сообщества.");
        if (categories.length < 1 || categories.length > 3) throw new ApiError(400, "Выбери от 1 до 3 категорий.");
        const categoryValidation = await validateCategoryKind(db, categories, kind);
        if (categoryValidation.error) {
          console.error("Admin edit category type validation failed:", categoryValidation.error.code || "UNKNOWN");
          throw new ApiError(500, "Не удалось проверить категории. Попробуй ещё раз.");
        }
        if (!categoryValidation.valid) {
          throw new ApiError(400, "Категории должны соответствовать выбранному типу публикации.");
        }

        const avatarProvided = body.avatar_path !== undefined;
        const avatarPath = avatarProvided ? (String(body.avatar_path || "").trim() || null) : null;
        // New admin uploads must exist before the community row can reference them.
        // Existing owner avatars live under the owner's TID and remain valid unchanged.
        if (avatarPath && avatarPath.startsWith("a/" + tid + "/")) {
          const filename = avatarPath.split("/")[2];
          if (!/^[0-9a-f-]{36}\.jpg$/.test(filename)) {
            throw new ApiError(400, "Некорректное изображение");
          }
          const { data: currentCommunity, error: currentCommunityError } = await db.from("communities")
            .select("avatar_path").eq("id", communityId).maybeSingle();
          if (currentCommunityError) {
            console.error("Admin avatar current-path lookup failed:", currentCommunityError.code);
            throw new ApiError(500, "Не удалось проверить текущее изображение сообщества.");
          }
          if (!currentCommunity) throw new ApiError(404, "Сообщество не найдено.");
          if (avatarPath !== currentCommunity.avatar_path) {
            await validateCommunityAvatarObject(db, avatarPath);
          }
        }
        const websiteUrl = cleanWebsiteUrl(body.website_url);
        const result = await rpc("tx_admin_edit_community", {
          p_actor: tid,
          p_community_id: communityId,
          p_title: title,
          p_description: description,
          p_kind: kind,
          p_categories: categories,
          p_avatar_path: avatarPath,
          p_avatar_provided: avatarProvided,
          p_website_url: websiteUrl,
          p_reason: reason,
        });

        const changedFields: string[] = Array.isArray(result?.changed_fields) ? result.changed_fields : [];
        const actorName = cleanText(result?.actor_name || result?.actor_username || String(tid), 80);
        const communityLink = result?.community_username
          ? "https://t.me/" + cleanText(result.community_username, 40).replace(/^@/, "")
          : cleanText(result?.community_link, 200);
        const changedFieldLabels: Record<string, string> = {
          title: "название",
          description: "описание",
          kind: "тип сообщества",
          category_id: "категория",
          category_ids: "категории",
          avatar_path: "фотография",
          website_url: "ссылка на сайт",
        };
        const changedSummary = [...new Set(changedFields.map((field) => changedFieldLabels[field] || field))];
        await sendAdminReport("community_admin_edit", [
          "✏️ Администратор изменил профиль сообщества",
          "",
          "Сообщество: " + result.title,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "Изменено: " + changedSummary.join(", "),
          "Причина: " + reason,
          "",
          "Кто выполнил: " + result.actor_role + " " + actorName,
          "Telegram ID: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));

        data = {
          id: result.id,
          title: result.title,
          description: result.description,
          kind: result.kind,
          category_id: result.category_id,
          category_ids: result.category_ids,
          avatar_path: result.avatar_path,
          website_url: result.website_url,
        };
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
