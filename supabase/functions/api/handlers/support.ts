// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";

type SupportContext = {
  db: any;
  tid: number;
  body: any;
  displayName: string;
  user: { username?: string };
  sendAdminReport: (eventName: string, message: string) => Promise<void>;
};

/**
 * Обработчики пользовательской и административной техподдержки.
 * Проверки доступа и формат ответов сохранены такими же, как в API router.
 */
export async function handleSupportAction(
  action: string,
  { db, tid, body, displayName, user, sendAdminReport }: SupportContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      // Обращения в поддержку: пользовательская и административная части.
      case "support_list": {
        const { data: tickets, error: ticketsError } = await db.from("support_tickets")
          .select("id,user_tid,subject,category,status,created_at,updated_at,closed_at,user_read_at,staff_read_at")
          .eq("user_tid", tid).order("updated_at", { ascending: false }).limit(50);
        if (ticketsError) {
          console.error("Support ticket list failed", ticketsError.code);
          throw new ApiError(500, "Не удалось загрузить обращения.");
        }
        const ticketIds = (tickets ?? []).map((ticket: any) => Number(ticket.id));
        if (!ticketIds.length) { data = []; break; }
        const { data: messages, error: messagesError } = await db.from("support_messages")
          .select("id,ticket_id,sender_tid,sender_role,body,created_at")
          .in("ticket_id", ticketIds).order("created_at", { ascending: true });
        if (messagesError) {
          console.error("Support messages lookup failed", messagesError.code);
          throw new ApiError(500, "Не удалось загрузить переписку.");
        }
        const senderIds = [...new Set([tid, ...(messages ?? []).map((message: any) => Number(message.sender_tid))])];
        const { data: profiles, error: profilesError } = await db.from("profiles")
          .select("tid,name,username").in("tid", senderIds);
        if (profilesError) {
          console.error("Support sender profile lookup failed", profilesError.code);
          throw new ApiError(500, "Не удалось загрузить данные переписки.");
        }
        const profileMap = new Map((profiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
        data = (tickets ?? []).map((ticket: any) => {
          const ticketMessages = (messages ?? []).filter((message: any) => Number(message.ticket_id) === Number(ticket.id));
          const lastStaffMessage = [...ticketMessages].reverse().find((message: any) => message.sender_role === "staff");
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
        const { count: openCount, error: countError } = await db.from("support_tickets")
          .select("id", { count: "exact", head: true }).eq("user_tid", tid).in("status", ["open", "in_progress", "waiting_user"]);
        if (countError) throw new ApiError(500, "Не удалось проверить текущие обращения.");
        if ((openCount || 0) >= 5) throw new ApiError(429, "У тебя уже есть 5 незакрытых обращений. Продолжи переписку в одном из них.");
        const { data: ticket, error: ticketError } = await db.from("support_tickets")
          .insert({ user_tid: tid, subject, category }).select("id,subject,category,status,created_at,updated_at").single();
        if (ticketError || !ticket) {
          console.error("Support ticket create failed", ticketError?.code);
          throw new ApiError(500, "Не удалось создать обращение. Попробуй позже.");
        }
        const { data: firstMessage, error: messageError } = await db.from("support_messages")
          .insert({ ticket_id: ticket.id, sender_tid: tid, sender_role: "user", body: message })
          .select("id,ticket_id,sender_role,body,created_at").single();
        if (messageError) {
          await db.from("support_tickets").delete().eq("id", ticket.id).eq("user_tid", tid);
          console.error("Support first message save failed", messageError.code);
          throw new ApiError(500, "Не удалось сохранить сообщение. Попробуй ещё раз.");
        }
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
        const { data: ticket, error: ticketError } = await db.from("support_tickets")
          .select("id,status").eq("id", ticketId).eq("user_tid", tid).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");
        const { data: saved, error: saveError } = await db.from("support_messages")
          .insert({ ticket_id: ticketId, sender_tid: tid, sender_role: "user", body: message })
          .select("id,created_at").single();
        if (saveError) throw new ApiError(500, "Не удалось отправить сообщение.");
        const nextStatus = ["resolved", "closed"].includes(ticket.status) ? "open" : "open";
        const { error: updateError } = await db.from("support_tickets")
          .update({ status: nextStatus, updated_at: saved.created_at, closed_at: null }).eq("id", ticketId).eq("user_tid", tid);
        if (updateError) throw new ApiError(500, "Сообщение отправлено, но статус обращения не обновился.");
        await sendAdminReport("support_user_reply", [
          "💬 Новое сообщение в обращении Bendor-X",
          "",
          "Обращение №" + ticketId,
          "Пользователь: " + displayName + (user.username ? " @" + cleanText(user.username, 32) : ""),
          "Telegram ID: " + tid,
          "",
          message,
        ].join("\n"));
        data = { id: saved.id, created_at: saved.created_at, status: nextStatus };
        break;
      }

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

      case "support_mark_read": {
        const ticketId = positiveInteger(body.ticket_id);
        const now = new Date().toISOString();
        const { data: ticket, error: ticketError } = await db.from("support_tickets").select("id").eq("id", ticketId).eq("user_tid", tid).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");
        const { error: updateError } = await db.from("support_tickets").update({ user_read_at: now }).eq("id", ticketId).eq("user_tid", tid);
        if (updateError) throw new ApiError(500, "Не удалось отметить сообщения прочитанными.");
        data = { id: ticketId, read_at: now };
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
