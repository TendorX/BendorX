// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, cleanWebsiteUrl, positiveInteger } from "../../_shared/validation.ts";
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
          website_url: "ссылка на сайт",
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
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
