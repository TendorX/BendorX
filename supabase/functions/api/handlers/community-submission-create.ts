// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { validateCategoryKind } from "./category-kind-validation.js";
import { sendCategorySubscriptionNotifications } from "./category-subscription-notifications.ts";
import { cleanText, cleanWebsiteUrl, positiveInteger } from "../../_shared/validation.ts";

const ALLOWED_CARD_THEMES = new Set(['violet','ocean','sunset','emerald','ruby','gold','blue','midnight','crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber','copper','graphite','plum','mint','sand','aurora','galaxy','tropical','default']);
const ALLOWED_CARD_FRAMES = new Set(['none','claws','thorns','chain','royal']);
const ALLOWED_CARD_EMOJIS = new Set(['✨','🔥','⚡','🚀','💎','🎮','👑','🌸','⭐','🦋','🐼','🎯','💫','🌙','🍀','🎧','🧩','❤️','☀️','🪐']);


import type { CommunitySubmissionContext } from "./community-submissions-context.ts";

/** Создание новой публикации сообщества и проверка подключения Telegram-бота. */
export async function handleCommunitySubmissionCreateAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken }: CommunitySubmissionContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "submit": {
        const submittedLink = cleanText(body.link, 300);
        const websiteUrl = cleanWebsiteUrl(body.website_url);
        const privateChatId = body.private_chat_id ? String(body.private_chat_id) : "";
        const connectedChatId = body.connected_chat_id ? String(body.connected_chat_id) : privateChatId;
        let botVerifiedConnection = false;
        if (privateChatId && (!/^-?\d{5,20}$/.test(privateChatId) ||
            !/^https?:\/\/(?:www\.)?(?:t\.me|telegram\.me)\/(?:\+[a-zA-Z0-9_-]+|joinchat\/[a-zA-Z0-9_-]+)\/?$/i.test(submittedLink))) {
          throw new ApiError(400, "Для закрытого сообщества укажи корректную пригласительную ссылку Telegram.");
        }
        if (connectedChatId) {
          if (!/^-?\d{5,20}$/.test(connectedChatId) || (privateChatId && connectedChatId !== privateChatId)) {
            throw new ApiError(400, "Некорректное подключённое Telegram-сообщество.");
          }
          const { data: trackedChat, error: trackedChatError } = await db.from("bot_connected_chats")
            .select("chat_id,chat_type").eq("chat_id", connectedChatId).in("bot_status", ["creator", "administrator"]).maybeSingle();
          if (trackedChatError || !trackedChat) {
            throw new ApiError(403, "Бот больше не подключён к этому сообществу как администратор. Обнови список.");
          }

          const botMeResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getMe");
          const botMePayload = await botMeResponse.json().catch(() => null);
          const botId = Number(botMePayload?.result?.id);
          if (!botMeResponse.ok || botMePayload?.ok !== true || !Number.isSafeInteger(botId)) {
            throw new ApiError(503, "Не удалось проверить бота в Telegram.");
          }

          const [memberResponse, botMemberResponse, chatResponse] = await Promise.all([
            fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChatMember", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: connectedChatId, user_id: tid }),
            }),
            fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChatMember", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: connectedChatId, user_id: botId }),
            }),
            fetch("https://api.telegram.org/bot" + verifiedBotToken + "/getChat", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: connectedChatId }),
            }),
          ]);
          const [memberPayload, botMemberPayload, chatPayload] = await Promise.all([
            memberResponse.json().catch(() => null),
            botMemberResponse.json().catch(() => null),
            chatResponse.json().catch(() => null),
          ]);
          if (!memberResponse.ok || memberPayload?.ok !== true ||
              !["creator", "administrator"].includes(String(memberPayload.result?.status))) {
            throw new ApiError(403, "Telegram не подтвердил, что ты администратор этого сообщества.");
          }
          const botMember = botMemberPayload?.result;
          if (!botMemberResponse.ok || botMemberPayload?.ok !== true ||
              !["creator", "administrator"].includes(String(botMember?.status))) {
            throw new ApiError(403, "Бот должен быть администратором этого сообщества.");
          }
          const freshChat = chatPayload?.ok === true ? chatPayload.result : null;
          if (!chatResponse.ok || !freshChat) throw new ApiError(503, "Не удалось повторно проверить сообщество в Telegram.");
          const actualUsername = cleanText(freshChat.username || "", 32).replace(/^@/, "").toLowerCase();
          const submittedUsername = cleanText(body.username, 40).replace(/^@/, "").toLowerCase();
          if (privateChatId) {
            if (actualUsername) throw new ApiError(400, "Выбранное сообщество не является закрытой группой.");
            // Для закрытой группы подтверждаем владельца автоматически только если
            // ссылка совпадает с invite_link, который Telegram вернул именно этому боту.
            botVerifiedConnection = Boolean(freshChat.invite_link && String(freshChat.invite_link) === submittedLink);
          } else {
            if (!actualUsername || actualUsername !== submittedUsername) {
              throw new ApiError(403, "Ссылка не совпадает с сообществом, выбранным из списка Telegram.");
            }
            botVerifiedConnection = true;
          }
          if (trackedChat.chat_type === "channel" && botMember.status !== "creator" && botMember.can_post_messages !== true) {
            throw new ApiError(403, "Боту нужно разрешить публикацию сообщений в канале.");
          }
        }
        const tags = String(body.tags ?? "")
          .split(",")
          .map((tag: string) => cleanText(tag, 24))
          .filter(Boolean)
          .slice(0, 5);

        const cardTheme = ALLOWED_CARD_THEMES.has(String(body.card_theme)) ? String(body.card_theme) : 'violet';
        const cardFrame = ALLOWED_CARD_FRAMES.has(String(body.card_frame)) ? String(body.card_frame) : 'none';
        const cardEmoji = ALLOWED_CARD_EMOJIS.has(String(body.card_emoji)) ? String(body.card_emoji) : '✨';

        // Не даём одному пустому/устаревшему значению категории
        // прервать отправку всей заявки. Принимаем только реальные положительные ID.
        const categories = Array.isArray(body.categories)
          ? [...new Set(body.categories
              .map((value: unknown) => Number(value))
              .filter((value: number) => Number.isSafeInteger(value) && value > 0))]
          : [];
        if (categories.length < 1 || categories.length > 3) {
          throw new ApiError(400, "Выбери от 1 до 3 действующих категорий и попробуй ещё раз.");
        }
        const communityKind = cleanText(body.kind, 12);
        const categoryValidation = await validateCategoryKind(db, categories, communityKind);
        if (categoryValidation.error) {
          console.error("Community category type validation failed:", categoryValidation.error.code || "UNKNOWN");
          throw new ApiError(500, "Не удалось проверить категории. Попробуй ещё раз.");
        }
        if (!categoryValidation.valid) {
          throw new ApiError(400, "Категории должны соответствовать выбранному типу публикации.");
        }

        // Проверяем фотографию до создания записи: иначе ошибка загрузки оставит уже созданную заявку.
        const avatar = typeof body.avatar === "string" ? body.avatar : "";
        if (avatar) {
          if (!new RegExp("^a/" + tid + "/[0-9a-f-]{36}\\.jpg$").test(avatar)) {
            throw new ApiError(400, "Некорректное изображение");
          }
          const filename = avatar.split("/")[2];
          const { data: uploadedFiles, error: avatarLookupError } = await db.storage
            .from("community-media")
            .list("a/" + tid, { search: filename });
          if (avatarLookupError) {
            console.error("Avatar lookup failed:", avatarLookupError.code);
            throw new ApiError(500, "Не удалось проверить загруженное изображение.");
          }
          if (!uploadedFiles?.some((file: any) => file.name === filename)) {
            throw new ApiError(400, "Изображение не загружено, попробуйте ещё раз");
          }
        }

        const submission = await rpc("tx_submit_multi_complete", {
          p_tid: tid,
          p_username: cleanText(body.username, 40),
          p_title: cleanText(body.title, 80),
          p_desc: cleanText(body.description, 500),
          p_cats: categories,
          p_tags: tags,
          p_kind: cleanText(body.kind, 12),
          p_private_link: privateChatId ? submittedLink : null,
          p_website_url: websiteUrl,
          p_avatar_path: avatar || null,
          p_card_theme: cardTheme,
          p_card_frame: cardFrame,
          p_card_emoji: cardEmoji,
          p_owner_verified: botVerifiedConnection,
          p_verified_chat_id: botVerifiedConnection ? connectedChatId : null,
        });

        const communityId = Number(submission?.id);
        if (!Number.isSafeInteger(communityId) || communityId <= 0) {
          console.error("Community submit RPC returned an invalid ID");
          throw new ApiError(500, "Не удалось подтвердить создание заявки. Обратись в поддержку.");
        }
        const submissionStatus = String(submission.status || "");
        if (!["pending", "approved"].includes(submissionStatus)) {
          console.error("Community submit RPC returned an invalid status");
          throw new ApiError(500, "Не удалось подтвердить статус заявки. Обратись в поддержку.");
        }

        if (submissionStatus === "approved") {
          await sendCategorySubscriptionNotifications(db, verifiedBotToken, communityId);
        }

        // Send a best-effort notification to the private admin group.
        // A Telegram delivery failure must never undo a successfully created submission.
        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const { data: submitted, error: submittedError } = await db
              .from("communities")
              .select("id,title,username,link,kind,created_at,owner_tid,status")
              .eq("id", communityId)
              .eq("owner_tid", tid)
              .maybeSingle();

            if (submittedError || !submitted) {
              console.error("Admin notification: community lookup failed", submittedError?.code);
            } else {
              const kindLabel = submitted.kind === "channel" ? "Канал"
                : submitted.kind === "supergroup" ? "Супергруппа"
                  : submitted.kind === "bot" ? "Бот" : "Группа / чат";
              const userLabel = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""]
                .filter(Boolean).join(" ");
              const isAdminPublished = submitted.status === "approved";
              const message = isAdminPublished
                ? [
                    "✅ Администратор добавил сообщество",
                    "",
                    `Администратор: ${userLabel}`,
                    `Telegram ID: ${tid}`,
                    `Сообщество: ${cleanText(submitted.title, 80)}`,
                    `Тип: ${kindLabel}`,
                    `Ссылка: ${cleanText(submitted.link, 200)}`,
                    `Сообщество №: ${submitted.id}`,
                    `Дата: ${new Date(submitted.created_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" })}`,
                    "",
                    "Статус: опубликовано без модерации"
                  ].join("\n")
                : [
                    "🔔 Новая заявка на модерацию",
                    "",
                    `Пользователь: ${userLabel}`,
                    `Telegram ID: ${tid}`,
                    `Название: ${cleanText(submitted.title, 80)}`,
                    `Тип: ${kindLabel}`,
                    `Ссылка: ${cleanText(submitted.link, 200)}`,
                    `Заявка №: ${submitted.id}`,
                    `Дата: ${new Date(submitted.created_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" })}`,
                    "",
                    "Статус: ожидает проверки"
                  ].join("\n");

              const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true })
              });
              const telegramResult = await telegramResponse.json();
              if (!telegramResponse.ok || telegramResult?.ok !== true) {
                console.error("Admin Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
              }
            }
          } catch (notificationError) {
            console.error("Admin Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; notifications are disabled");
        }

        data = {
          id: communityId,
          status: submissionStatus,
          owner_verified: Boolean(submission.owner_verified),
        };

        break;
      }

      // Очередь модерации, жалобы и решения модераторов.
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
