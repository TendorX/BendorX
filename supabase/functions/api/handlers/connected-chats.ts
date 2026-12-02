// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";
import { ensureWelcomeWebhook } from "../../_shared/telegram-auth.ts";

type ConnectedChatsContext = {
  db: any;
  tid: number;
  body: any;
  verifiedBotToken: string;
  cacheTelegramChatPhoto: (chatId: string, photo: any) => Promise<string | null>;
};

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(items.length, Math.max(1, Math.floor(concurrency)));
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }));
  return results;
}

/** Проверка подключённых чатов и публикация промопостов владельцами. */
export async function handleConnectedChatsAction(
  action: string,
  { db, tid, body, verifiedBotToken, cacheTelegramChatPhoto }: ConnectedChatsContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      case "my_connected_communities": {
        try { await ensureWelcomeWebhook(verifiedBotToken); }
        catch (webhookError) {
          console.error("Community picker webhook setup failed:", webhookError instanceof Error ? webhookError.message : "unknown");
          throw new ApiError(503, "Не удалось подготовить проверку сообществ. Попробуй ещё раз позже.");
        }

        const { data: connected, error: connectedError } = await db
          .from("bot_connected_chats")
          .select("chat_id,title,username,chat_type,bot_status")
          .eq("bot_status", "administrator")
          .order("updated_at", { ascending: false })
          .limit(25);
        if (connectedError) {
          console.error("Connected Telegram chats lookup failed:", connectedError.code);
          throw new ApiError(500, "Не удалось загрузить подключённые сообщества.");
        }

        const botMeResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getMe");
        const botMePayload = await botMeResponse.json().catch(() => null);
        if (!botMeResponse.ok || botMePayload?.ok !== true || !Number.isSafeInteger(Number(botMePayload.result?.id))) {
          throw new ApiError(503, "Не удалось проверить права бота в Telegram.");
        }
        const botId = Number(botMePayload.result.id);

        const candidates = await mapWithConcurrency(connected || [], 5, async (chat: any) => {
          const base = {
            chat_id: String(chat.chat_id),
            title: cleanText(chat.title, 120) || "Без названия",
            username: cleanText(chat.username, 32).replace(/^@/, "") || null,
            kind: chat.chat_type === "channel" ? "channel" : "group",
          };
          try {
            const memberResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChatMember", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chat.chat_id, user_id: tid }),
            });
            const memberPayload = await memberResponse.json().catch(() => null);
            if (!memberResponse.ok || memberPayload?.ok !== true) return null;
            const memberStatus = memberPayload.result?.status;
            if (!["creator", "administrator"].includes(String(memberStatus))) return null;

            const botMemberResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChatMember", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chat.chat_id, user_id: botId }),
            });
            const botMemberPayload = await botMemberResponse.json().catch(() => null);
            if (!botMemberResponse.ok || botMemberPayload?.ok !== true) return null;
            const botMember = botMemberPayload.result;
            if (!["creator", "administrator"].includes(String(botMember?.status))) return null;
            if (chat.chat_type === "channel" && botMember?.status !== "creator" && botMember?.can_post_messages !== true) return null;

            const chatResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chat.chat_id }),
            });
            const chatPayload = await chatResponse.json().catch(() => null);
            const freshChat = chatPayload?.ok === true ? chatPayload.result : null;
            if (!freshChat) {
              console.warn("Telegram getChat failed for connected community", {
                chatId: String(chat.chat_id),
                status: chatResponse.status,
                errorCode: chatPayload?.error_code || null,
                description: chatPayload?.description || null,
              });
            }
            const username = cleanText(freshChat?.username || base.username || "", 32).replace(/^@/, "") || null;
            const avatarUrl = freshChat ? await cacheTelegramChatPhoto(String(chat.chat_id), freshChat.photo) : null;
            return {
              ...base,
              title: cleanText(freshChat?.title || base.title, 120) || base.title,
              description: cleanText(freshChat?.description || "", 500),
              username,
              invite_link: cleanText(freshChat?.invite_link || "", 300) || null,
              avatar_url: avatarUrl,
              status: "ready",
              is_private: !username,
            };
          } catch {
            return null;
          }
        });

        data = candidates.filter(Boolean);
        break;
      }

      case "publish_promo_post": {
        const communityId = positiveInteger(body.community_id);
        const chatId = String(body.chat_id || "").trim();
        if (!/^-?\d{5,20}$/.test(chatId)) throw new ApiError(400, "Выбери Telegram-сообщество для публикации.");
        const postText = String(body.text ?? "")
          .replace(/\r\n?/g, "\n")
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, " ")
          .split("\n")
          .map((line) => line.replace(/[ \t]+/g, " ").trim())
          .join("\n")
          .trim()
          .slice(0, 3000);
        if (postText.length < 20) throw new ApiError(400, "Текст публикации слишком короткий.");

        const { data: community, error: communityError } = await db.from("communities")
          .select("id,title,status,owner_tid")
          .eq("id", communityId)
          .eq("owner_tid", tid)
          .eq("status", "approved")
          .maybeSingle();
        if (communityError || !community) throw new ApiError(403, "Опубликовать пост можно только о своём опубликованном сообществе.");

        const { data: connectedChat, error: connectedChatError } = await db.from("bot_connected_chats")
          .select("chat_id,title,username,chat_type,bot_status")
          .eq("chat_id", chatId)
          .eq("bot_status", "administrator")
          .maybeSingle();
        if (connectedChatError || !connectedChat) throw new ApiError(403, "Бот больше не является администратором этого сообщества. Обнови список.");

        const botMeResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getMe");
        const botMePayload = await botMeResponse.json().catch(() => null);
        if (!botMeResponse.ok || botMePayload?.ok !== true) throw new ApiError(503, "Не удалось проверить бота в Telegram.");
        const botId = Number(botMePayload.result?.id);

        const [userMemberResponse, botMemberResponse] = await Promise.all([
          fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChatMember", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, user_id: tid }),
          }),
          fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChatMember", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, user_id: botId }),
          }),
        ]);
        const [userMember, botMember] = await Promise.all([
          userMemberResponse.json().catch(() => null),
          botMemberResponse.json().catch(() => null),
        ]);
        if (!userMemberResponse.ok || userMember?.ok !== true || !["creator", "administrator"].includes(String(userMember.result?.status))) {
          throw new ApiError(403, "Telegram не подтвердил, что ты администратор выбранного сообщества.");
        }
        if (!botMemberResponse.ok || botMember?.ok !== true || !["creator", "administrator"].includes(String(botMember.result?.status))) {
          throw new ApiError(403, "Бот больше не имеет прав администратора в выбранном сообществе.");
        }
        if (connectedChat.chat_type === "channel" && botMember.result?.status !== "creator" && botMember.result?.can_post_messages !== true) {
          throw new ApiError(403, "У бота нет права публиковать сообщения в этом канале. Выдай ему разрешение «Публикация сообщений».");
        }

        const keyboard = {
          inline_keyboard: [[{
            text: "🚀 Открыть Bendor-X",
            url: "https://t.me/BendorX_bot",
          }]],
        };
        const telegramResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/sendMessage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: postText,
            reply_markup: keyboard,
            disable_web_page_preview: true,
          }),
        });
        const telegramResult = await telegramResponse.json().catch(() => null);
        if (!telegramResponse.ok || telegramResult?.ok !== true) {
          console.error("Promo post Telegram send failed", telegramResult?.error_code ?? telegramResponse.status);
          if (telegramResult?.error_code === 403) throw new ApiError(403, "Telegram запретил публикацию. Проверь права бота в выбранном сообществе.");
          throw new ApiError(502, "Telegram не смог опубликовать сообщение. Попробуй ещё раз.");
        }
        const sentMessage = telegramResult.result;
        const sentChat = sentMessage?.chat || {};
        const messageUrl = sentChat.username && sentMessage?.message_id
          ? "https://t.me/" + sentChat.username + "/" + sentMessage.message_id
          : null;
        data = {
          chat_title: cleanText(sentChat.title || connectedChat.title, 120),
          message_url: messageUrl,
          message_id: sentMessage?.message_id ?? null,
        };
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
