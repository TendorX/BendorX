// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";

type StaffContext = {
  db: any;
  tid: number;
  body: any;
  displayName: string;
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
  rpc: (functionName: string, args: Record<string, unknown>) => Promise<any>;
};

/** Поиск пользователей и управление ролями персонала. */
export async function handleStaffAction(
  action: string,
  { db, tid, body, displayName, sendAdminReport, rpc }: StaffContext,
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
        if (/^\d+$/.test(needle)) {
          const targetTid = Number(needle);
          if (!Number.isSafeInteger(targetTid) || targetTid <= 0) throw new ApiError(400, "Некорректный Telegram ID");
          lookup = lookup.eq("tid", targetTid);
        } else {
          if (!/^[a-zA-Z0-9_]{4,32}$/.test(needle)) throw new ApiError(400, "Некорректный username");
          // Telegram usernames may contain underscores. Escape LIKE wildcards so
          // the lookup remains an exact, case-insensitive username match.
          lookup = lookup.ilike("username", needle.replace(/[_%\\]/g, "\\          lookup = lookup.ilike("username", needle);"));
        }
        const { data: found, error: findError } = await lookup.maybeSingle();
        if (findError) throw new ApiError(500, "Не удалось выполнить поиск пользователя");
        if (!found) throw new ApiError(404, "Пользователь не найден. Он должен хотя бы один раз открыть Bendor-X.");
        data = found;
        break;
      }

      case "staff_set_role": {
        const targetTid = positiveInteger(body.target_tid);
        const nextRole = cleanText(body.role, 20);
        const target = await rpc("tx_staff_set_role", {
          p_actor: tid,
          p_target: targetTid,
          p_role: nextRole,
        }) as { tid: number; name: string; username: string | null; from_role: string; role: string };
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
          "Прежняя роль: " + (roleLabels[target.from_role] || target.from_role),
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
