// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import type { SupportContext } from "./support-context.ts";
import { groupSupportMessages } from "./support-message-groups.js";

/** Пользовательские обращения в техподдержку. */
export async function handleSupportUserAction(
  action: string,
  { db, tid, body, displayName, user, sendAdminReport, rpc }: SupportContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "support_unread": {
        data = await rpc("tx_support_user_unread", { p_tid: tid });
        break;
      }

      case "support_list": {
        const requestedTicketId = body.ticket_id ? positiveInteger(body.ticket_id) : null;
        let ticketQuery = db.from("support_tickets")
          .select("id,user_tid,subject,category,status,created_at,updated_at,closed_at,user_read_at,staff_read_at")
          .eq("user_tid", tid);
        if (requestedTicketId) ticketQuery = ticketQuery.eq("id", requestedTicketId);
        const { data: tickets, error: ticketsError } = await ticketQuery
          .order("updated_at", { ascending: false }).order("id", { ascending: false }).limit(requestedTicketId ? 1 : 50);
        if (ticketsError) {
          console.error("Support ticket list failed", ticketsError.code);
          throw new ApiError(500, "Не удалось загрузить обращения.");
        }
        const ticketIds = (tickets ?? []).map((ticket: any) => Number(ticket.id));
        if (!ticketIds.length) { data = []; break; }
        if (!requestedTicketId) {
          const unreadRows = await rpc("tx_support_user_unread", { p_tid: tid });
          const unreadIds = new Set((unreadRows ?? []).filter((row: any) => row.unread).map((row: any) => Number(row.ticket_id)));
          data = (tickets ?? []).map((ticket: any) => ({
            ...ticket,
            unread_for_user: unreadIds.has(Number(ticket.id)),
            messages: [],
          }));
          break;
        }
        // PostgREST may cap one response at 1,000 rows. Read every page so
        // long-running conversations do not silently lose their message history.
        const messages: any[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data: page, error: messagesError } = await db.from("support_messages")
            .select("id,ticket_id,sender_tid,sender_role,body,created_at")
            .in("ticket_id", ticketIds)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + 999);
          if (messagesError) {
            console.error("Support messages lookup failed", messagesError.code);
            throw new ApiError(500, "Не удалось загрузить переписку.");
          }
          messages.push(...(page ?? []));
          if (!page || page.length < 1000) break;
        }
        const senderIds = [...new Set([tid, ...(messages ?? []).map((message: any) => Number(message.sender_tid))])];
        const { data: profiles, error: profilesError } = await db.from("profiles")
          .select("tid,name,username").in("tid", senderIds);
        if (profilesError) {
          console.error("Support sender profile lookup failed", profilesError.code);
          throw new ApiError(500, "Не удалось загрузить данные переписки.");
        }
        const profileMap = new Map((profiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
        const { messagesByTicket, lastMessageByTicket: lastStaffMessageByTicket } =
          groupSupportMessages(messages ?? [], "staff");
        data = (tickets ?? []).map((ticket: any) => {
          const ticketId = Number(ticket.id);
          const ticketMessages = messagesByTicket.get(ticketId) ?? [];
          const lastStaffMessage = lastStaffMessageByTicket.get(ticketId);
          return {
          ...ticket,
          unread_for_user: Boolean(lastStaffMessage && (!ticket.user_read_at || new Date(lastStaffMessage.created_at).getTime() > new Date(ticket.user_read_at).getTime())),
          messages: ticketMessages.map((message: any) => {
            const sender: any = profileMap.get(Number(message.sender_tid));
            return { id: message.id, sender_role: message.sender_role, sender_name: sender?.name || (message.sender_role === "staff" ? "Поддержка Bendor-X" : "Вы"), sender_username: sender?.username || null, body: message.body, created_at: message.created_at };
          }),
        };
        });
        break;
      }

      case "support_create": {
        const subject = cleanText(body.subject, 120);
        const category = cleanText(body.category, 24).toLowerCase();
        const message = cleanText(body.message, 4000);
        const allowedCategories = new Set(["account", "community", "payments", "technical", "other"]);
        if (subject.length < 4) throw new ApiError(400, "Тема обращения должна содержать не менее 4 символов.");
        if (!allowedCategories.has(category)) throw new ApiError(400, "Выбери категорию обращения.");
        if (message.length < 10) throw new ApiError(400, "Опиши проблему подробнее — минимум 10 символов.");

        // Не позволяем одному аккаунту создавать поток обращений.
        await rpc("tx_rate_limit_consume", {
          p_action: "support_create",
          p_actor: tid,
          p_limit: 5,
          p_window_seconds: 3600,
        });

        const created = await rpc("tx_support_create", {
          p_tid: tid,
          p_subject: subject,
          p_category: category,
          p_message: message,
        }) as { ticket: any; message: any };
        const ticket = created.ticket;
        const firstMessage = created.message;
        const categoryLabels: Record<string, string> = {
          account: "Аккаунт и вход", community: "Сообщества и публикации",
          payments: "Оплата и продвижение", technical: "Техническая проблема", other: "Другое",
        };
        const userLabel = [displayName, user.username ? "@" + cleanText(user.username, 32) : ""].filter(Boolean).join(" ");
        await sendAdminReport("support_ticket_created", [
          "🆘 Новое обращение в техподдержку Bendor-X",
          "",
          "Обращение №" + ticket.id,
          "Тема: " + subject,
          "Категория: " + categoryLabels[category],
          "Пользователь: " + (userLabel || "Пользователь Telegram"),
          "Telegram ID: " + tid,
          "",
          message,
          "",
          "Открой панель управления Bendor-X → Техподдержка.",
        ].join("\n"));
        data = { ...ticket, messages: [{ id: firstMessage.id, sender_role: "user", sender_name: displayName, body: firstMessage.body, created_at: firstMessage.created_at }] };
        break;
      }

      case "support_reply": {
        const ticketId = positiveInteger(body.ticket_id);
        const message = cleanText(body.message, 4000);
        if (message.length < 2) throw new ApiError(400, "Напиши сообщение.");

        // Ограничиваем частоту ответов, чтобы защитить очередь и уведомления.
        await rpc("tx_rate_limit_consume", {
          p_action: "support_reply",
          p_actor: tid,
          p_limit: 30,
          p_window_seconds: 3600,
        });

        const saved = await rpc("tx_support_user_reply", {
          p_tid: tid,
          p_ticket_id: ticketId,
          p_message: message,
        }) as { id: number; created_at: string; status: string };
        await sendAdminReport("support_user_reply", [
          "💬 Новое сообщение в обращении Bendor-X",
          "",
          "Обращение №" + ticketId,
          "Пользователь: " + displayName + (user.username ? " @" + cleanText(user.username, 32) : ""),
          "Telegram ID: " + tid,
          "",
          message,
        ].join("\n"));
        data = { id: saved.id, created_at: saved.created_at, status: saved.status };
        break;
      }

      case "support_mark_read": {
        const ticketId = positiveInteger(body.ticket_id);
        const now = new Date().toISOString();
        const { data: ticket, error: updateError } = await db.from("support_tickets")
          .update({ user_read_at: now })
          .eq("id", ticketId)
          .eq("user_tid", tid)
          .select("id,user_read_at")
          .maybeSingle();
        if (updateError) throw new ApiError(500, "Не удалось отметить сообщения прочитанными.");
        if (!ticket) throw new ApiError(404, "Обращение не найдено.");
        data = { id: ticket.id, read_at: ticket.user_read_at };
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
