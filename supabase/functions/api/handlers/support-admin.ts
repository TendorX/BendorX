// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { SupportContext } from "./support-context.ts";
import { groupSupportMessages } from "./support-message-groups.js";

/** Административная очередь, ответы и статусы обращений. */
export async function handleSupportAdminAction(
  action: string,
  { db, tid, body, displayName, user, sendAdminReport, rpc }: SupportContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "support_admin_unread": {
        data = await rpc("tx_support_staff_unread", { p_tid: tid });
        break;
      }

      case "support_admin_list": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) {
          throw new ApiError(403, "Недостаточно прав.");
        }
        const requestedTicketId = body.ticket_id ? positiveInteger(body.ticket_id) : null;
        let ticketQuery = db.from("support_tickets")
          .select("id,user_tid,subject,category,status,created_at,updated_at,closed_at,user_read_at,staff_read_at");
        if (requestedTicketId) ticketQuery = ticketQuery.eq("id", requestedTicketId);
        const { data: tickets, error: ticketsError } = await ticketQuery
          .order("updated_at", { ascending: false }).order("id", { ascending: false }).limit(requestedTicketId ? 1 : 100);
        if (ticketsError) {
          console.error("Support admin list failed", ticketsError.code);
          throw new ApiError(500, "Не удалось загрузить обращения.");
        }
        const ticketIds = (tickets ?? []).map((ticket: any) => Number(ticket.id));
        const userIds = [...new Set((tickets ?? []).map((ticket: any) => Number(ticket.user_tid)))];
        if (!ticketIds.length) { data = []; break; }
        if (!requestedTicketId) {
          const unreadRows = await rpc("tx_support_staff_unread", { p_tid: tid });
          const unreadIds = new Set((unreadRows ?? []).filter((row: any) => row.unread).map((row: any) => Number(row.ticket_id)));
          const { data: listProfiles, error: listProfilesError } = await db.from("profiles")
            .select("tid,name,username,photo_url").in("tid", userIds);
          if (listProfilesError) {
            console.error("Support admin profile lookup failed", listProfilesError.code);
            throw new ApiError(500, "Не удалось загрузить переписку обращений.");
          }
          const listProfileMap = new Map((listProfiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
          data = (tickets ?? []).map((ticket: any) => {
            const owner: any = listProfileMap.get(Number(ticket.user_tid));
            return {
              ...ticket,
              unread_for_staff: unreadIds.has(Number(ticket.id)),
              user_name: owner?.name || "Пользователь Telegram",
              user_username: owner?.username || null,
              messages: [],
            };
          });
          break;
        }
        // The default PostgREST response limit can truncate large support queues.
        // Fetch messages in stable pages instead of silently omitting older replies.
        const messages: any[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data: page, error: messagesError } = await db.from("support_messages")
            .select("id,ticket_id,sender_tid,sender_role,body,created_at")
            .in("ticket_id", ticketIds)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + 999);
          if (messagesError) {
            console.error("Support admin messages lookup failed", messagesError.code);
            throw new ApiError(500, "Не удалось загрузить переписку обращений.");
          }
          messages.push(...(page ?? []));
          if (!page || page.length < 1000) break;
        }
        const { data: profiles, error: profilesError } = await db.from("profiles")
          .select("tid,name,username,photo_url").in("tid", userIds);
        if (profilesError) {
          console.error("Support admin profile lookup failed", profilesError.code);
          throw new ApiError(500, "Не удалось загрузить переписку обращений.");
        }
        const profileMap = new Map((profiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
        const { messagesByTicket, lastMessageByTicket: lastUserMessageByTicket } =
          groupSupportMessages(messages ?? [], "user");
        data = (tickets ?? []).map((ticket: any) => {
          const owner: any = profileMap.get(Number(ticket.user_tid));
          const ticketId = Number(ticket.id);
          const ticketMessages = messagesByTicket.get(ticketId) ?? [];
          const lastUserMessage = lastUserMessageByTicket.get(ticketId);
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
        const ticketId = positiveInteger(body.ticket_id);
        const message = cleanText(body.message, 4000);
        if (message.length < 2) throw new ApiError(400, "Напиши ответ.");
        data = await rpc("tx_support_admin_reply", {
          p_tid: tid,
          p_ticket_id: ticketId,
          p_message: message,
        });
        break;
      }

      case "support_admin_mark_read": {
        const ticketId = positiveInteger(body.ticket_id);
        data = await rpc("tx_support_admin_mark_read", {
          p_tid: tid,
          p_ticket_id: ticketId,
        });
        break;
      }

      case "support_admin_status": {
        const ticketId = positiveInteger(body.ticket_id);
        const status = cleanText(body.status, 24).toLowerCase();
        const allowedStatuses = new Set(["open", "in_progress", "waiting_user", "resolved", "closed"]);
        if (!allowedStatuses.has(status)) throw new ApiError(400, "Некорректный статус обращения.");
        data = await rpc("tx_support_admin_status", {
          p_tid: tid,
          p_ticket_id: ticketId,
          p_status: status,
        });
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
