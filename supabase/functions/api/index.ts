
// deno-lint-ignore-file no-explicit-any

// TENDORX API
// Авторизация только через проверенный Telegram initData.
// Service Role Key и токен бота хранятся только в Secrets Supabase.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ApiError, HEADERS, response } from "../_shared/http.ts";
import { cleanText, cleanWebsiteUrl, positiveInteger } from "../_shared/validation.ts";
import { ensureWelcomeWebhook, verifyTelegram } from "../_shared/telegram-auth.ts";
import { handleSupportAction } from "./handlers/support.ts";
import { handlePromotionAdminAction } from "./handlers/promotions-admin.ts";
import { handleStaffAction } from "./handlers/staff.ts";
import { handleNotificationAction } from "./handlers/notifications.ts";
import { handleCommunityAdminAction } from "./handlers/community-admin.ts";
import { handleCommunitySubmissionAction } from "./handlers/community-submissions.ts";
import { handleModerationAction } from "./handlers/moderation.ts";
import { handleTelegramPreviewAction } from "./handlers/telegram-preview.ts";
import { handleCommunityAction } from "./handlers/community-actions.ts";
import { cacheTelegramChatPhoto as cacheTelegramChatPhotoImage, cacheTelegramProfilePhoto as cacheTelegramProfilePhotoImage } from "../_shared/telegram-media.ts";
import { handlePublicPromotionAction } from "./handlers/promotions-public.ts";
import { handleConnectedChatsAction } from "./handlers/connected-chats.ts";
import { handleStorageAction } from "./handlers/storage.ts";
import { handleCategorySubscriptionAction } from "./handlers/category-subscriptions.ts";
import { handleImprovementSuggestionAction } from "./handlers/improvement-suggestions.ts";
import { splitTelegramAdminReport } from "../_shared/telegram-message.js";

// Кэш публичных превью Telegram на время жизни Edge Function instance.
// Это снижает повторные обращения к Telegram; TTL ограничен 10 минутами.

const MAX_REQUEST_BODY_BYTES = 20_000;

// Ограничиваем тело во время чтения потока, а не после req.text(),
// чтобы большой запрос не занимал память Edge Function целиком.
async function readLimitedRequestBody(req: Request): Promise<string> {
  const contentLength = req.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_REQUEST_BODY_BYTES) {
    throw new ApiError(413, "Слишком большой запрос");
  }

  const reader = req.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > MAX_REQUEST_BODY_BYTES) {
      try {
        await reader.cancel();
      } catch {
        // Ошибка отмены потока не должна менять ответ 413.
      }
      throw new ApiError(413, "Слишком большой запрос");
    }

    chunks.push(value);
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(bodyBytes);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: HEADERS });
  }

  try {
    if (req.method !== "POST") {
      throw new ApiError(405, "Method not allowed");
    }

    // Проверяем оба допустимых имени секрета, не выводя значения секретов в логи.
    const botTokenEntries = [
      ["BENDORX_BOT_TOKEN", (Deno.env.get("BENDORX_BOT_TOKEN") || "").trim()],
      ["TELEGRAM_BOT_TOKEN", (Deno.env.get("TELEGRAM_BOT_TOKEN") || "").trim()],
      ["TENDORX_BOT_TOKEN", (Deno.env.get("TENDORX_BOT_TOKEN") || "").trim()],
      ["BOT_TOKEN", (Deno.env.get("BOT_TOKEN") || "").trim()],
    ].filter((entry) => entry[1]).filter((entry, index, all) =>
      all.findIndex((candidate) => candidate[1] === entry[1]) === index
    );
    const botTokens = botTokenEntries.map((entry) => entry[1]);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!botTokens.length || !supabaseUrl || !serviceKey) {
      console.error("API configuration is incomplete");
      throw new ApiError(500, "Ошибка конфигурации сервера");
    }

    const rawBody = await readLimitedRequestBody(req);

    let body: any;

    try {
      body = JSON.parse(rawBody);
    } catch {
      throw new ApiError(400, "Некорректный JSON");
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw new ApiError(400, "Некорректный запрос");
    }

    // Подпись Telegram должна совпасть с токеном именно этого бота.
    // Не доверяем данным пользователя, пока одна из проверок не прошла.
    let user: any = null;
    let verified = false;
    let verifiedBotToken = "";
    let lastAuthError: unknown = null;

    for (const candidateToken of botTokens) {
      try {
        user = await verifyTelegram(
          String(body.initData ?? ""),
          candidateToken,
        );
        verifiedBotToken = candidateToken;
        verified = true;
        break;
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        lastAuthError = error;
      }
    }

    if (!verified) {
      // Never call Telegram for an unauthenticated request: otherwise a public
      // endpoint could amplify invalid initData attempts into outbound API calls.
      const configuredSecretNames = botTokenEntries.map(([name]) => name);
      let incomingUserId: number | null = null;
      try {
        const parsedUser = JSON.parse(new URLSearchParams(String(body.initData ?? "")).get("user") ?? "null");
        if (Number.isSafeInteger(parsedUser?.id) && parsedUser.id > 0) incomingUserId = parsedUser.id;
      } catch { /* unverified input; diagnostic only */ }
      console.warn("Telegram initData verification failed", {
        initDataLength: String(body.initData ?? "").length,
        configuredSecretNames,
        incomingUserMatchesStoredMaster: incomingUserId !== null
          ? incomingUserId === Number(Deno.env.get("MASTER_ADMIN_TID") || 0)
          : null,
        reason: lastAuthError instanceof Error ? lastAuthError.message : "unknown",
      });
      if (lastAuthError) throw lastAuthError;
      throw new ApiError(500, "Ошибка конфигурации сервера");
    }

    // Telegram ID берётся только из проверенного initData.
    const tid: number = user.id;

    const db = createClient(supabaseUrl, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Общий серверный лимит защищает API и Telegram membership endpoint
    // от чрезмерной частоты запросов одного подтверждённого Telegram-аккаунта.
    // Отдельные лимиты конкретных действий продолжают действовать независимо.
    const { error: globalRateLimitError } = await db.rpc("tx_rate_limit_consume", {
      p_action: "api_global",
      p_actor: tid,
      p_limit: 120,
      p_window_seconds: 60,
    });
    if (globalRateLimitError) {
      if (globalRateLimitError.code === "TX429") {
        throw new ApiError(429, "Слишком много запросов. Подожди немного и попробуй снова.");
      }
      console.error("Global API rate limit check failed", globalRateLimitError.code);
      throw new ApiError(500, "Не удалось проверить частоту запросов");
    }

    // Membership is verified by Telegram for every protected API request.
    const membershipResponse = await fetch(
      `https://api.telegram.org/bot${verifiedBotToken}/getChatMember?chat_id=%40BendorX&user_id=${tid}`,
    );
    const membershipPayload = await membershipResponse.json().catch(() => null);
    if (!membershipResponse.ok || membershipPayload?.ok !== true) {
      console.error("Telegram membership check failed", membershipPayload?.error_code ?? membershipResponse.status);
      throw new ApiError(502, "Не удалось проверить подписку. Попробуйте ещё раз позже.");
    }
    const member = membershipPayload.result;
    const subscribed = member?.status === "creator" ||
      member?.status === "administrator" ||
      member?.status === "member" ||
      (member?.status === "restricted" && member?.is_member === true);

    if (body.action !== "check_subscription" && !subscribed) {
      throw new ApiError(403, "Для доступа к Bendor-X подпишись на канал @BendorX.");
    }

    const cacheTelegramProfilePhoto = (userId: number) =>
      cacheTelegramProfilePhotoImage(db, verifiedBotToken, userId);

    const cacheTelegramChatPhoto = (chatId: string, chatPhoto: any) =>
      cacheTelegramChatPhotoImage(db, verifiedBotToken, chatId, chatPhoto);

    const rpc = async (
      functionName: string,
      args: Record<string, unknown>,
    ) => {
      const { data, error } = await db.rpc(functionName, args);

      if (error) {
        if (error.code === "TX403") {
          console.error(
            "Database permission error:",
            functionName,
            error.code,
          );

          throw new ApiError(403, "Недостаточно прав");
        }

        if (error.code === "TX404") {
          throw new ApiError(403, error.message || "Сообщество больше недоступно для продвижения");
        }

        if (error.code === "TX409") {
          throw new ApiError(409, error.message || "Запись уже изменена. Обновите данные и повторите попытку.");
        }

        if (error.code === "TX410") {
          throw new ApiError(404, error.message || "Обращение не найдено.");
        }

        if (error.code === "TX411") {
          throw new ApiError(404, error.message || "Пользователь не найден.");
        }

        if (error.code === "TX429") {
          throw new ApiError(
            429,
            "Слишком много действий. Попробуйте позже.",
          );
        }

        if (String(error.message || "").includes("PROMOTION_SLOTS_FULL")) {
          throw new ApiError(409, "Все пять рекламных мест уже зарезервированы. Попробуйте немного позже.");
        }

        if (/^TX/.test(error.code ?? "")) {
          // Тексты TX-ошибок написаны в SQL для пользователя и безопасны для показа.
          throw new ApiError(400, error.message || "Не удалось выполнить действие");
        }

        console.error(
          "Database RPC error:",
          functionName,
          error.code,
        );

        throw new ApiError(
          500,
          "Внутренняя ошибка сервера",
        );
      }

      return data;
    };

    // Обновление профиля пользователя.
    const displayName = cleanText(
      [user.first_name, user.last_name]
        .filter(Boolean)
        .join(" ") || "Пользователь",
      64,
    );

    const { error: profileError } = await db
      .from("profiles")
      .upsert(
        {
          tid,
          name: displayName,
          username: user.username ?? null,
          photo_url: typeof user.photo_url === "string" && /^https:\/\//.test(user.photo_url) ? user.photo_url : undefined,
          last_seen: new Date().toISOString(),
        },
        { onConflict: "tid" },
      );

    if (profileError) {
      console.error(
        "Profile update failed:",
        profileError.code,
      );

      throw new ApiError(
        500,
        "Не удалось обновить профиль",
      );
    }

    // Назначение главного администратора.
    const masterTid = (
      Deno.env.get("MASTER_ADMIN_TID") ?? ""
    ).trim();

    if (masterTid) {
      if (!/^\d+$/.test(masterTid)) {
        console.error("MASTER_ADMIN_TID has invalid format");

        throw new ApiError(
          500,
          "Ошибка конфигурации администратора",
        );
      }

      if (String(tid) === masterTid) {
        const { error: adminError } = await db
          .from("profiles")
          .update({ role: "master_admin" })
          .eq("tid", tid);

        if (adminError) {
          console.error(
            "Master admin role update failed:",
            adminError.code,
          );

          throw new ApiError(
            500,
            "Не удалось проверить права администратора",
          );
        }
      }
    }

    let data: unknown;

    // Единая отправка отчётов в закрытый чат администраторов.
    // Ошибка Telegram не отменяет уже выполненное действие в Bendor-X.
    const sendAdminReport = async (eventName: string, message: string): Promise<void> => {
      const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
      if (!adminChatId) {
        console.error("[ADMIN REPORT NOT SENT] BENDORX_ADMIN_CHAT_ID is missing", { event: eventName });
        return;
      }
      try {
        const reportParts = splitTelegramAdminReport(message);
        for (let index = 0; index < reportParts.length; index++) {
          const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: adminChatId,
              text: reportParts[index],
              disable_web_page_preview: true,
            }),
          });
          const telegramResult = await telegramResponse.json().catch(() => null);
          if (!telegramResponse.ok || telegramResult?.ok !== true) {
            console.error("[ADMIN REPORT DELIVERY FAILED]", {
              event: eventName,
              status: telegramResponse.status,
              errorCode: telegramResult?.error_code ?? null,
              description: telegramResult?.description ?? null,
            });
            break;
          }
          console.info("[ADMIN REPORT SENT]", {
            event: eventName,
            messageId: telegramResult.result?.message_id ?? null,
            part: index + 1,
          });
        }
      } catch (reportError) {
        console.error("[ADMIN REPORT DELIVERY FAILED]", { event: eventName, error: reportError });
      }
    };

    const getAdminActorLabel = async (): Promise<{ role: string; label: string }> => {
      const { data: actorProfile, error: actorProfileError } = await db
        .from("profiles").select("role").eq("tid", tid).maybeSingle();
      if (actorProfileError) console.warn("Admin report actor role lookup failed", actorProfileError.code);
      const actorRole = String(actorProfile?.role || "").toLowerCase();
      const role = actorRole === "master_admin" ? "главный администратор"
        : ["admin", "administrator"].includes(actorRole) ? "администратор" : "модератор";
      const actorName = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""].filter(Boolean).join(" ");
      return { role, label: actorName || "Сотрудник Bendor-X" };
    };

    switch (body.action) {
      // Публичный каталог, рекламные места и публикация промопостов.
      case "check_subscription": {
        data = { subscribed, channel: "@BendorX" };
        break;
      }


      // Публичные рекламные размещения и оплата вынесены в отдельный модуль.
      case "active_promotions":
      case "promotion_invoice": {
        const publicPromotionResult = await handlePublicPromotionAction(body.action, {
          db,
          tid,
          body,
          rpc,
          verifiedBotToken,
        });
        if (!publicPromotionResult.handled) {
          throw new ApiError(400, "Неизвестное действие продвижения");
        }
        data = publicPromotionResult.data;
        break;
      }

      // Подключённые Telegram-чаты и промопосты обрабатываются отдельно.
      case "my_connected_communities":
      case "publish_promo_post": {
        const connectedChatsResult = await handleConnectedChatsAction(body.action, {
          db,
          tid,
          body,
          verifiedBotToken,
          cacheTelegramChatPhoto,
        });
        if (!connectedChatsResult.handled) {
          throw new ApiError(400, "Неизвестное действие Telegram-сообществ");
        }
        data = connectedChatsResult.data;
        break;
      }

      // Профиль, голоса, избранное и переходы обрабатываются отдельным модулем.
      case "community_website":
      case "me":
      case "vote":
      case "fav":
      case "community_stats":
      case "community_owner_status":
      case "click":
      case "unvote": {
        const communityResult = await handleCommunityAction(body.action, {
          db,
          tid,
          body,
          rpc,
        });
        if (!communityResult.handled) {
          throw new ApiError(400, "Неизвестное действие сообщества");
        }
        data = communityResult.data;
        break;
      }

      // Telegram-превью обрабатывается отдельным модулем с собственным кэшем.
      case "telegram_preview": {
        const previewResult = await handleTelegramPreviewAction(body.action, {
          db,
          tid,
          body,
          user,
          verifiedBotToken,
          rpc,
        });
        if (!previewResult.handled) {
          throw new ApiError(400, "Неизвестное действие Telegram-превью");
        }
        data = previewResult.data;
        break;
      }

      case "submit_edit":
      case "community_edit_detail":
      case "my_edits":
      case "submit": {
        const submissionResult = await handleCommunitySubmissionAction(body.action, {
          db,
          tid,
          body,
          rpc,
          displayName,
          user,
          verifiedBotToken,
        });
        if (!submissionResult.handled) {
          throw new ApiError(400, "Неизвестное действие публикации сообщества");
        }
        data = submissionResult.data;
        break;
      }

      // Очередь заявок, жалобы и решения модераторов вынесены в отдельный модуль.
      case "queue":
      case "report_submit":
      case "report_resolve":
      case "moderate_edit":
      case "stats":
      case "moderate": {
        const moderationResult = await handleModerationAction(body.action, {
          db,
          tid,
          body,
          rpc,
          displayName,
          user,
          verifiedBotToken,
          cacheTelegramProfilePhoto,
        });
        if (!moderationResult.handled) {
          throw new ApiError(400, "Неизвестное действие модерации");
        }
        data = moderationResult.data;
        break;
      }

      // Административное управление рекламными размещениями.
      case "promotion_admin_list":
      case "promotion_admin_create":
      case "promotion_admin_update":
      case "promotion_remove": {
        const promotionResult = await handlePromotionAdminAction(body.action, {
          db,
          tid,
          body,
          rpc,
          getAdminActorLabel,
          sendAdminReport,
        });
        if (!promotionResult.handled) {
          throw new ApiError(400, "Неизвестное действие управления рекламой");
        }
        data = promotionResult.data;
        break;
      }

      // Подготовка загрузки пользовательских файлов в Storage.
      // Загрузка файлов в Storage вынесена в отдельный модуль.
      case "upload_url": {
        const storageResult = await handleStorageAction(body.action, { db, tid, rpc });
        if (!storageResult.handled) {
          throw new ApiError(400, "Неизвестное действие загрузки файлов");
        }
        data = storageResult.data;
        break;
      }

      // Уведомления пользователя обрабатываются отдельным модулем.
      case "notes_latest":
      case "notes_read":
      case "notes_delete_all": {
        const notificationResult = await handleNotificationAction(body.action, {
          db,
          tid,
          body,
          rpc,
        });
        if (!notificationResult.handled) {
          throw new ApiError(400, "Неизвестное действие уведомлений");
        }
        data = notificationResult.data;
        break;
      }

      // Персональные подписки на категории.
      case "category_subscriptions_get":
      case "category_subscriptions_save": {
        const subscriptionResult = await handleCategorySubscriptionAction(body.action, {
          db,
          tid,
          body,
          rpc,
        });
        if (!subscriptionResult.handled) {
          throw new ApiError(400, "Неизвестное действие подписок на категории");
        }
        data = subscriptionResult.data;
        break;
      }

      // Предложения пользователей по развитию приложения.
      case "suggestion_create": {
        const suggestionResult = await handleImprovementSuggestionAction(body.action, {
          db,
          tid,
          body,
          user,
          displayName,
          rpc,
          sendAdminReport,
        });
        if (!suggestionResult.handled) {
          throw new ApiError(400, "Неизвестное действие предложений");
        }
        data = suggestionResult.data;
        break;
      }

      // Техподдержка вынесена в отдельный доменный обработчик.
      case "support_unread":
      case "support_list":
      case "support_create":
      case "support_reply":
      case "support_admin_unread":
      case "support_admin_list":
      case "support_admin_reply":
      case "support_mark_read":
      case "support_admin_mark_read":
      case "support_admin_status": {
        const supportResult = await handleSupportAction(body.action, {
          db,
          tid,
          body,
          displayName,
          user,
          rpc,
          sendAdminReport,
        });
        if (!supportResult.handled) {
          throw new ApiError(400, "Неизвестное действие техподдержки");
        }
        data = supportResult.data;
        break;
      }

      // Администрирование сообществ и системные действия.
      // Административные действия над сообществами вынесены в доменный модуль.
      case "admin_set_owner_verified":
      case "admin_community_insights":
      case "admin_edit_community":
      case "admin_freeze":
      case "admin_delete":
      case "admin_purge":
      case "admin_restore":
      case "admin_list": {
        const communityAdminResult = await handleCommunityAdminAction(body.action, {
          db,
          tid,
          body,
          rpc,
          displayName,
          user,
          verifiedBotToken,
          sendAdminReport,
          getAdminActorLabel,
        });
        if (!communityAdminResult.handled) {
          throw new ApiError(400, "Неизвестное административное действие над сообществом");
        }
        data = communityAdminResult.data;
        break;
      }

      // Поиск пользователей и управление ролями вынесены в отдельный модуль.
      case "staff_list":
      case "staff_search":
      case "staff_set_role": {
        const staffResult = await handleStaffAction(body.action, {
          db,
          tid,
          body,
          displayName,
          sendAdminReport,
          rpc,
        });
        if (!staffResult.handled) {
          throw new ApiError(400, "Неизвестное действие управления персоналом");
        }
        data = staffResult.data;
        break;
      }

      default: {
        throw new ApiError(400, "Неизвестное действие");
      }
    }

    return response(200, {
      ok: true,
      data,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return response(error.status, {
        error: error.message,
      });
    }

    console.error("Unexpected API error:", error);

    return response(500, {
      error: "Внутренняя ошибка сервера",
    });
  }
});
