// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { SupportContext } from "./support-context.ts";

/** Административная очередь, ответы и статусы обращений. */
export async function handleSupportAdminAction(
  action: string,
  { db, tid, body, displayName, user, sendAdminReport }: SupportContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "support_admin_list": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator", "analyst"].includes(actor.role)) {
          throw new ApiError(403, "Недостаточно прав.");
        }
        const { data: tickets, error: ticketsError } = await db.from("support_tickets")
          .select("id,user_tid,subject,category,status,created_at,updated_at,closed_at,user_read_at,staff_read_at")
          .order("updated_at", { ascending: false }).limit(100);
        if (ticketsError) {
          console.error("Support admin list failed", ticketsError.code);
          throw new ApiError(500, "Не удалось загрузить обращения.");
        }
        const ticketIds = (tickets ?? []).map((ticket: any) => Number(ticket.id));
        const userIds = [...new Set((tickets ?? []).map((ticket: any) => Number(ticket.user_tid)))];
        if (!ticketIds.length) { data = []; break; }
        const [{ data: messages, error: messagesError }, { data: profiles, error: profilesError }] = await Promise.all([
          db.from("support_messages").select("id,ticket_id,sender_tid,sender_role,body,created_at")
            .in("ticket_id", ticketIds).order("created_at", { ascending: true }),
          db.from("profiles").select("tid,name,username,photo_url").in("tid", userIds),
        ]);
        if (messagesError || profilesError) {
          console.error("Support admin detail lookup failed", messagesError?.code || profilesError?.code);
          throw new ApiError(500, "Не удалось загрузить переписку обращений.");
        }
        const profileMap = new Map((profiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
        data = (tickets ?? []).map((ticket: any) => {
          const owner: any = profileMap.get(Number(ticket.user_tid));
          const ticketMessages = (messages ?? []).filter((message: any) => Number(message.ticket_id) === Number(ticket.id));
          const lastUserMessage = [...ticketMessages].reverse().find((message: any) => message.sender_role === "user");
          return {
            ...ticket,
            unread_for_staff: Boolean(lastUserMessage && (!ticket.staff_read_at || new Date(lastUserMessage.created_at).getTime() > new Date(ticket.staff_read_at).getTime())),
            user_name: owner?.name || "Пользователь Telegram",
            user_username: owner?.username || null,
            messages: ticketMessages.map((message: any) => ({
              id: message.id, sender_role: message.sender_role,
              sender_name: message.sender_role === "staff" ? "Поддержка Bendor-X" : (owner?.name || "Пользователь Telegram"),
              body: message.body, created_at: message.created_at,
            })),
          };
        });
        break;
      }

      case "support_admin_reply": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) {
          throw new ApiError(403, "Недостаточно прав.");
        }
        const ticketId = positiveInteger(body.ticket_id);
        const message = cleanText(body.message, 4000);
        if (message.length < 2) throw new ApiError(400, "Напиши ответ.");
        const { data: ticket, error: ticketError } = await db.from("support_tickets")
          .select("id,user_tid,status").eq("id", ticketId).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");
        const { data: saved, error: saveError } = await db.from("support_messages")
          .insert({ ticket_id: ticketId, sender_tid: tid, sender_role: "staff", body: message })
          .select("id,created_at").single();
        if (saveError) throw new ApiError(500, "Не удалось отправить ответ.");
        const { error: updateError } = await db.from("support_tickets")
          .update({ status: "waiting_user", updated_at: saved.created_at, closed_at: null }).eq("id", ticketId);
        if (updateError) throw new ApiError(500, "Ответ отправлен, но статус обращения не обновился.");
        data = { id: saved.id, created_at: saved.created_at, status: "waiting_user" };
        break;
      }

      case "support_admin_mark_read": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator", "analyst"].includes(actor.role)) throw new ApiError(403, "Недостаточно прав.");
        const ticketId = positiveInteger(body.ticket_id);
        const now = new Date().toISOString();
        const { data: ticket, error: ticketError } = await db.from("support_tickets").select("id").eq("id", ticketId).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");
        const { error: updateError } = await db.from("support_tickets").update({ staff_read_at: now }).eq("id", ticketId);
        if (updateError) throw new ApiError(500, "Не удалось отметить сообщения прочитанными.");
        data = { id: ticketId, read_at: now };
        break;
      }

      case "support_admin_status": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) {
          throw new ApiError(403, "Недостаточно прав.");
        }
        const ticketId = positiveInteger(body.ticket_id);
        const status = cleanText(body.status, 24).toLowerCase();
        const allowedStatuses = new Set(["open", "in_progress", "waiting_user", "resolved", "closed"]);
        if (!allowedStatuses.has(status)) throw new ApiError(400, "Некорректный статус обращения.");
        const { data: ticket, error: ticketError } = await db.from("support_tickets")
          .select("id,user_tid").eq("id", ticketId).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");
        const now = new Date().toISOString();
        const { error: updateError } = await db.from("support_tickets").update({
          status, updated_at: now, closed_at: ["resolved", "closed"].includes(status) ? now : null,
        }).eq("id", ticketId);
        if (updateError) throw new ApiError(500, "Не удалось изменить статус обращения.");
        if (["resolved", "closed"].includes(status)) {
          const { error: noteError } = await db.from("notifications").insert({
            tid: Number(ticket.user_tid), title: "Обращение закрыто",
            body: "Обращение №" + ticketId + " отмечено как решённое. Если вопрос остался, открой его и напиши нам снова.",
          });
          if (noteError) console.warn("Support status notification failed", noteError.code);
        }
        data = { id: ticketId, status };
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
