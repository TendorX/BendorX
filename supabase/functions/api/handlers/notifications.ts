// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { positiveInteger } from "../../_shared/validation.ts";

type NotificationContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (name: string, params?: Record<string, unknown>) => Promise<any>;
};

/** Получение, прочтение и удаление пользовательских уведомлений. */
export async function handleNotificationAction(
  action: string,
  { db, tid, body, rpc }: NotificationContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      // Уведомления пользователя.
      case "notes_latest": {
        const { data: notes, error: notesError } = await db
          .from("notifications")
          .select("id,title,body,created_at,read_at")
          .eq("tid", tid)
          .order("id", { ascending: false })
          .limit(20);
        if (notesError) {
          console.error("Latest notifications lookup failed", notesError.code);
          throw new ApiError(500, "Не удалось обновить уведомления.");
        }
        data = (notes ?? []).map((note: any) => ({
          id: note.id, title: note.title, body: note.body, at: note.created_at, read_at: note.read_at,
        }));
        break;
      }
      case "notes_read": {
        data = await rpc("tx_notes_read", { p_tid: tid, p_id: body.id ? positiveInteger(body.id) : null });
        break;
      }
      case "notes_delete_all": {
        const { data: actor, error: actorError } = await db
          .from("profiles").select("banned").eq("tid", tid).maybeSingle();
        if (actorError || actor?.banned) {
          throw new ApiError(403, "Недостаточно прав");
        }
        const { data: deleted, error: deleteError } = await db
          .from("notifications").delete().eq("tid", tid).select("id");
        if (deleteError) {
          console.error("All notifications delete failed:", deleteError.code);
          throw new ApiError(500, "Не удалось удалить уведомления");
        }
        data = deleted?.length || 0;
        break;
      }
    default:
      return { handled: false };
  }

  return { handled: true, data };
}
