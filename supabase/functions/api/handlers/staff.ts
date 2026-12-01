// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";

type StaffContext = {
  db: any;
  tid: number;
  body: any;
  displayName: string;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
};

/** Поиск пользователей и управление ролями персонала. */
export async function handleStaffAction(
  action: string,
  { db, tid, body, displayName, sendAdminReport }: StaffContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      // Управление персоналом доступно исключительно master_admin.
      // Управление ролями и персоналом.
      case "staff_list": {
        const { data: actor, error: actorError } = await db
          .from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || actor?.role !== "master_admin" || actor?.banned) {
          throw new ApiError(403, "Управлять ролями может только главный администратор");
        }
        const { data: staff, error: staffError } = await db
          .from("profiles")
          .select("tid,name,username,role,last_seen")
          .in("role", ["master_admin", "admin", "moderator"])
          .order("role", { ascending: true })
          .order("name", { ascending: true })
          .limit(200);
        if (staffError) throw new ApiError(500, "Не удалось загрузить список персонала");
        data = staff ?? [];
        break;
      }

      case "staff_search": {
        const { data: actor, error: actorError } = await db
          .from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || actor?.role !== "master_admin" || actor?.banned) {
          throw new ApiError(403, "Искать пользователей для назначения ролей может только главный администратор");
        }
        const needle = cleanText(body.query, 64).replace(/^@/, "");
        if (!needle) throw new ApiError(400, "Введи Telegram ID или username");
        let lookup = db.from("profiles").select("tid,name,username,role,last_seen");
        if (/^\\d+$/.test(needle)) {
          const targetTid = Number(needle);
          if (!Number.isSafeInteger(targetTid) || targetTid <= 0) throw new ApiError(400, "Некорректный Telegram ID");
          lookup = lookup.eq("tid", targetTid);
        } else {
          if (!/^[a-zA-Z0-9_]{4,32}$/.test(needle)) throw new ApiError(400, "Некорректный username");
          lookup = lookup.ilike("username", needle);
        }
        const { data: found, error: findError } = await lookup.maybeSingle();
        if (findError) throw new ApiError(500, "Не удалось выполнить поиск пользователя");
        if (!found) throw new ApiError(404, "Пользователь не найден. Он должен хотя бы один раз открыть Bendor-X.");
        data = found;
        break;
      }

      case "staff_set_role": {
        const { data: actor, error: actorError } = await db
          .from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || actor?.role !== "master_admin" || actor?.banned) {
          throw new ApiError(403, "Выдавать и снимать роли может только главный администратор");
        }
        const targetTid = positiveInteger(body.target_tid);
        const nextRole = cleanText(body.role, 20);
        if (!["user", "admin", "moderator"].includes(nextRole)) {
          throw new ApiError(400, "Недопустимая роль");
        }
        if (targetTid === tid) throw new ApiError(400, "Нельзя изменить собственную роль из этой панели");
        const { data: target, error: targetError } = await db
          .from("profiles").select("tid,name,username,role").eq("tid", targetTid).maybeSingle();
        if (targetError) throw new ApiError(500, "Не удалось проверить пользователя");
        if (!target) throw new ApiError(404, "Пользователь не найден");
        if (target.role === "master_admin") throw new ApiError(403, "Нельзя изменить роль главного администратора");
        const { error: updateError } = await db.from("profiles").update({ role: nextRole }).eq("tid", targetTid);
        if (updateError) throw new ApiError(500, "Не удалось изменить роль пользователя");
        const { error: auditError } = await db.from("audit_log").insert({
          actor_tid: tid,
          action: "staff_role_change",
          target: "user:" + targetTid,
          details: { from: target.role, to: nextRole, username: target.username ?? null }
        });
        if (auditError) console.error("Staff role audit write failed:", auditError.code);
        const roleLabels: Record<string, string> = {
          user: "пользователь",
          moderator: "модератор",
          admin: "администратор",
        };
        await sendAdminReport("staff_role_change", [
          "👤 Изменена роль сотрудника",
          "",
          "Пользователь: " + cleanText(target.name || "Пользователь", 80),
          ...(target.username ? ["Username: @" + cleanText(target.username, 32)] : []),
          "Telegram ID: " + targetTid,
          "Прежняя роль: " + (roleLabels[target.role] || target.role),
          "Новая роль: " + (roleLabels[nextRole] || nextRole),
          "",
          "Кто изменил: главный администратор " + displayName,
          "Telegram ID администратора: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));
        data = { tid: targetTid, role: nextRole };
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
