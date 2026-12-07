
// deno-lint-ignore-file no-explicit-any

// TENDORX API
// Авторизация только через проверенный Telegram initData.
// Service Role Key и токен бота хранятся только в Secrets Supabase.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { shouldNotifySupportCounterpart } from "./supportConversationFlow.js";

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const encoder = new TextEncoder();

// Кэш публичных превью Telegram на время жизни Edge Function instance.
// Это снижает повторные обращения к Telegram; TTL ограничен 10 минутами.
const telegramPreviewCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
const TELEGRAM_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const TELEGRAM_PREVIEW_CACHE_MAX_ENTRIES = 200;
const ALLOWED_CARD_THEMES = new Set(['violet','ocean','sunset','emerald','ruby','gold','blue','midnight','crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber','copper','graphite','plum','mint','sand','aurora','galaxy','tropical','default']);
const ALLOWED_CARD_FRAMES = new Set(['none','claws','thorns','chain','royal']);
const ALLOWED_CARD_EMOJIS = new Set(['✨','🔥','⚡','🚀','💎','🎮','👑','🌸','⭐','🦋','🐼','🎯','💫','🌙','🍀','🎧','🧩','❤️','☀️','🪐']);

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...HEADERS,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function hmac(keyBytes: Uint8Array, data: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(data)),
  );
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "")
    .replace(
      /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function cleanWebsiteUrl(value: unknown) {
  const raw = cleanText(value, 500);
  if (!raw) return null;
  let parsed: URL;
  try { parsed = new URL(raw); } catch { throw new ApiError(400, "Укажите полную ссылку на сайт, начиная с https://"); }
  if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
    throw new ApiError(400, "Ссылка на сайт должна быть безопасной HTTPS-ссылкой.");
  }
  return parsed.toString();
}

function positiveInteger(value: unknown) {
  const number = Number(value);

  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new ApiError(400, "Неверные параметры запроса");
  }

  return number;
}

// Автоматически подключаем /start webhook при первом запросе главного администратора.
let webhookReadyUntil = 0;

async function ensureWelcomeWebhook(botToken: string) {
  // Avoid hammering Telegram setWebhook: it is a configuration operation,
  // not something that should run on every Mini App API request.
  if (Date.now() < webhookReadyUntil) return;

  const webhookUrl = "https://jbqyndtrbqmvzghqihak.supabase.co/functions/v1/bot-webhook";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`${botToken}:bendorx-welcome-webhook-v1`),
  );
  const secretToken = toHex(new Uint8Array(digest));
  const requiredUpdates = ["message", "pre_checkout_query", "my_chat_member"];

  const infoResponse = await fetch(`https://api.telegram.org/bot${botToken}/getWebhookInfo`);
  const info = await infoResponse.json().catch(() => null);
  if (!infoResponse.ok || info?.ok !== true) {
    throw new Error(`Telegram getWebhookInfo failed: ${info?.error_code ?? infoResponse.status}`);
  }

  const currentUpdates = Array.isArray(info.result?.allowed_updates)
    ? info.result.allowed_updates
    : [];
  const webhookIsReady = info.result?.url === webhookUrl &&
    requiredUpdates.every((update) => currentUpdates.includes(update));

  if (webhookIsReady) {
    webhookReadyUntil = Date.now() + 10 * 60 * 1000;
    return;
  }

  const setResponse = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: requiredUpdates,
      drop_pending_updates: false,
    }),
  });
  const setResult = await setResponse.json().catch(() => null);
  if (!setResponse.ok || setResult?.ok !== true) {
    const retryAfter = setResult?.parameters?.retry_after;
    throw new Error(`Telegram setWebhook failed: ${setResult?.error_code ?? setResponse.status}${retryAfter ? ` (retry after ${retryAfter}s)` : ""}`);
  }
  webhookReadyUntil = Date.now() + 10 * 60 * 1000;
}

// Проверка подлинности Telegram initData.
async function verifyTelegram(
  initData: string,
  botToken: string,
): Promise<any> {
  if (!initData || initData.length > 4096) {
    throw new ApiError(
      401,
      "Не удалось проверить авторизацию Telegram. Откройте приложение заново.",
    );
  }

  const params = new URLSearchParams(initData);

  const hashes = params.getAll("hash");
  const authDates = params.getAll("auth_date");
  const users = params.getAll("user");

  if (
    hashes.length !== 1 ||
    authDates.length !== 1 ||
    users.length !== 1
  ) {
    throw new ApiError(
      401,
      "Некорректные данные авторизации Telegram",
    );
  }

  const receivedHash = hashes[0];

  if (!/^[a-f0-9]{64}$/i.test(receivedHash)) {
    throw new ApiError(401, "Некорректная подпись Telegram");
  }

  params.delete("hash");

  const checkString = Array.from(params.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  // Telegram Web Apps initData: HMAC(key="WebAppData", message=botToken).
  const secretKey = await hmac(
    encoder.encode("WebAppData"),
    botToken,
  );

  const calculatedHash = toHex(
    await hmac(secretKey, checkString),
  );

  if (!safeEqual(calculatedHash, receivedHash.toLowerCase())) {
    throw new ApiError(
      401,
      "Не удалось проверить авторизацию Telegram. Откройте приложение заново.",
    );
  }

  const authDate = Number(authDates[0]);
  const now = Math.floor(Date.now() / 1000);

  if (
    !Number.isSafeInteger(authDate) ||
    now - authDate > 3600 ||
    authDate - now > 30
  ) {
    throw new ApiError(
      401,
      "Сессия Telegram устарела. Откройте приложение заново.",
    );
  }

  let user: any;

  try {
    user = JSON.parse(users[0]);
  } catch {
    throw new ApiError(
      401,
      "Некорректные данные пользователя Telegram",
    );
  }

  if (
    !user ||
    !Number.isSafeInteger(user.id) ||
    user.id <= 0
  ) {
    throw new ApiError(
      401,
      "Не удалось определить пользователя Telegram",
    );
  }

  return user;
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

    const rawBody = await req.text();

    if (rawBody.length > 20000) {
      throw new ApiError(413, "Слишком большой запрос");
    }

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
      // Check which Telegram bot each configured token belongs to.
      // Log only variable names and public bot usernames, never tokens.
      const tokenChecks = await Promise.all(botTokenEntries.map(async (entry) => {
        try {
          const check = await fetch(`https://api.telegram.org/bot${entry[1]}/getMe`);
          const payload = await check.json();
          return {
            secretName: entry[0],
            validToken: payload?.ok === true,
            botUsername: payload?.ok === true ? payload.result?.username ?? null : null,
          };
        } catch {
          return { secretName: entry[0], validToken: false, botUsername: null };
        }
      }));
      let incomingUserId: number | null = null;
      try {
        const parsedUser = JSON.parse(new URLSearchParams(String(body.initData ?? "")).get("user") ?? "null");
        if (Number.isSafeInteger(parsedUser?.id) && parsedUser.id > 0) incomingUserId = parsedUser.id;
      } catch { /* unverified input; diagnostic only */ }
      console.warn("Telegram initData verification failed", {
        initDataLength: String(body.initData ?? "").length,
        tokenChecks,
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

    const db = createClient(supabaseUrl, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });


    const sendCategorySubscriptionNotifications = async (communityId: number) => {
      try {
        const { data: approvedCommunity, error: approvedLookupError } = await db
          .from("communities")
          .select("id,title,username,kind,category_id,category_ids")
          .eq("id", communityId)
          .maybeSingle();
        if (approvedLookupError || !approvedCommunity) {
          console.warn("Category notification skipped: approved publication lookup failed", approvedLookupError?.code ?? "NOT_FOUND");
          return;
        }

        const categoryIds = [...new Set(
          (Array.isArray(approvedCommunity.category_ids) && approvedCommunity.category_ids.length
            ? approvedCommunity.category_ids
            : approvedCommunity.category_id ? [approvedCommunity.category_id] : [])
            .map((value: unknown) => Number(value))
            .filter((value: number) => Number.isSafeInteger(value) && value > 0)
        )];
        if (!categoryIds.length) return;

        const contentType = approvedCommunity.kind === "bot" ? "bots" : "communities";
        const { data: categoryRows, error: categoryError } = await db
          .from("categories").select("id,title").in("id", categoryIds);
        if (categoryError) {
          console.warn("Category notification category lookup failed", categoryError.code);
          return;
        }

        const categoryTitles = new Map<number, string>(
          (categoryRows || []).map((row: any): [number, string] => [Number(row.id), cleanText(row.title, 80)])
        );
        const subscribers: any[] = [];
        for (let offset = 0; offset < 10000; offset += 1000) {
          const { data: page, error: subscriberError } = await db
            .from("category_subscriptions")
            .select("tid,category_id")
            .eq("content_type", contentType)
            .in("category_id", categoryIds)
            .range(offset, offset + 999);
          if (subscriberError) {
            console.warn("Category notification subscriber lookup failed", subscriberError.code);
            return;
          }
          subscribers.push(...(page || []));
          if (!page || page.length < 1000) break;
        }

        const recipients = new Map<number, Set<string>>();
        for (const row of subscribers) {
          const recipientTid = Number(row.tid);
          if (!Number.isSafeInteger(recipientTid) || recipientTid <= 0) continue;
          if (!recipients.has(recipientTid)) recipients.set(recipientTid, new Set());
          const categoryTitle = categoryTitles.get(Number(row.category_id));
          if (categoryTitle) recipients.get(recipientTid)!.add(categoryTitle);
        }
        if (!recipients.size) return;

        const { data: alreadySent, error: sentLookupError } = await db
          .from("category_notification_deliveries")
          .select("tid")
          .eq("community_id", communityId)
          .limit(10000);
        if (sentLookupError) console.warn("Category notification deduplication lookup failed", sentLookupError.code);
        const sentSet = new Set((alreadySent || []).map((row: any) => Number(row.tid)));
        const pendingRecipients = [...recipients.entries()].filter(([recipientTid]) => !sentSet.has(recipientTid));
        const title = cleanText(approvedCommunity.title, 80) || "Новая публикация";
        const username = cleanText(approvedCommunity.username, 40).replace(/^@/, "");
        const kindLabel = contentType === "bots" ? "бот" : approvedCommunity.kind === "channel" ? "канал" : "канал или чат";
        const telegramUrl = username ? "https://t.me/" + username : "";
        const delivered: number[] = [];

        for (let offset = 0; offset < pendingRecipients.length; offset += 20) {
          const batch = pendingRecipients.slice(offset, offset + 20);
          const results = await Promise.all(batch.map(async ([recipientTid, matchedCategories]) => {
            const categoryList = [...matchedCategories].join(", ");
            const message = [
              contentType === "bots" ? "🤖 НОВЫЙ БОТ В BENDOR-X" : "🆕 НОВЫЙ КАНАЛ / ЧАТ В BENDOR-X",
              "",
              "В категории " + categoryList + " появился новый проект!",
              "",
              "Название: " + title,
              "Тип: " + kindLabel,
              "Категория: " + categoryList,
              "",
              "Вы подписаны на уведомления об этой тематике.",
            ].join("\n");
            const replyMarkup = {
              inline_keyboard: [[
                { text: "🚀 Открыть Bendor-X", web_app: { url: "https://tendorx.github.io/BendorX/" } },
                ...(telegramUrl ? [{ text: "Открыть Telegram", url: telegramUrl }] : []),
              ]],
            };
            try {
              const telegramResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/sendMessage", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: recipientTid,
                  text: message,
                  reply_markup: replyMarkup,
                  disable_web_page_preview: true,
                }),
              });
              const telegramResult = await telegramResponse.json().catch(() => null);
              if (!telegramResponse.ok || telegramResult?.ok !== true) {
                console.warn("Category subscription Telegram delivery failed", {
                  error_code: telegramResult?.error_code ?? telegramResponse.status,
                  recipient_tid: recipientTid,
                });
                return null;
              }
              return recipientTid;
            } catch (deliveryError) {
              console.warn("Category subscription Telegram delivery error", {
                recipient_tid: recipientTid,
                error: deliveryError instanceof Error ? deliveryError.message : "unknown",
              });
              return null;
            }
          }));
          delivered.push(...results.filter((value): value is number => Number.isSafeInteger(value)));
        }

        if (delivered.length) {
          const { error: deliverySaveError } = await db
            .from("category_notification_deliveries")
            .upsert(delivered.map((recipientTid) => ({ community_id: communityId, tid: recipientTid })),
              { onConflict: "community_id,tid", ignoreDuplicates: true });
          if (deliverySaveError) console.warn("Category notification delivery log save failed", deliverySaveError.code);
        }
        console.info("Category subscription notifications processed", {
          community_id: communityId,
          content_type: contentType,
          recipients: recipients.size,
          delivered: delivered.length,
        });
      } catch (categoryNotificationError) {
        console.error("Category subscription notifications failed", categoryNotificationError);
      }
    };

    // Получаем именно фотографию Telegram-профиля пользователя по его проверенному Telegram ID.
    // Сохраняем файл в собственном Storage: Telegram file URL временный.
    const cacheTelegramProfilePhoto = async (userId: number): Promise<string | null> => {
      try {
        const photosResponse = await fetch(
          `https://api.telegram.org/bot${verifiedBotToken}/getUserProfilePhotos`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: userId, limit: 1 }),
            signal: AbortSignal.timeout(10000),
          },
        );
        const photosPayload = await photosResponse.json().catch(() => null);
        if (!photosResponse.ok || photosPayload?.ok !== true) {
          console.warn("Telegram user profile photo lookup failed", photosPayload?.error_code ?? photosResponse.status);
          return null;
        }

        const photoSizes = Array.isArray(photosPayload.result?.photos?.[0])
          ? photosPayload.result.photos[0]
          : [];
        if (!photoSizes.length) return null;
        const photo = [...photoSizes].sort((a: any, b: any) =>
          Number(b.width || 0) * Number(b.height || 0) - Number(a.width || 0) * Number(a.height || 0)
        )[0];
        if (!photo?.file_id) return null;

        const fileResponse = await fetch(
          `https://api.telegram.org/bot${verifiedBotToken}/getFile?file_id=${encodeURIComponent(photo.file_id)}`,
          { signal: AbortSignal.timeout(10000) },
        );
        const filePayload = await fileResponse.json().catch(() => null);
        const filePath = filePayload?.ok === true ? filePayload.result?.file_path : null;
        const fileSize = Number(filePayload?.result?.file_size || 0);
        if (!filePath || (fileSize > 0 && fileSize > 2 * 1024 * 1024)) return null;

        const imageResponse = await fetch(
          `https://api.telegram.org/file/bot${verifiedBotToken}/${filePath}`,
          { signal: AbortSignal.timeout(15000) },
        );
        const contentType = (imageResponse.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        if (!imageResponse.ok || contentType !== "image/jpeg") return null;
        const imageBytes = new Uint8Array(await imageResponse.arrayBuffer());
        if (!imageBytes.length || imageBytes.length > 2 * 1024 * 1024) return null;

        const storagePath = `profiles/${userId}/telegram-avatar.jpg`;
        const { error: uploadError } = await db.storage.from("community-media").upload(
          storagePath,
          imageBytes,
          { contentType: "image/jpeg", upsert: true, cacheControl: "3600" },
        );
        if (uploadError) {
          console.warn("Telegram profile photo storage failed", uploadError.message);
          return null;
        }

        const { data: publicUrl } = db.storage.from("community-media").getPublicUrl(storagePath);
        const photoUrl = publicUrl?.publicUrl;
        if (!photoUrl) return null;

        const { error: profilePhotoError } = await db.from("profiles")
          .update({ photo_url: photoUrl })
          .eq("tid", userId);
        if (profilePhotoError) {
          console.warn("Telegram profile photo profile update failed", profilePhotoError.code);
          return null;
        }
        return photoUrl;
      } catch (photoError) {
        console.warn("Telegram profile photo caching failed", photoError);
        return null;
      }
    };

    // Удаляем устаревшие копии аватара этого чата после успешной синхронизации.
    const removeStaleTelegramChatPhotos = async (chatId: string, keepFileName: string | null = null) => {
      try {
        const safeChatId = chatId.replace(/[^0-9-]/g, "");
        if (!safeChatId) return;
        const { data: files, error: listError } = await db.storage.from("community-media")
          .list("telegram-chats", { limit: 1000, search: safeChatId });
        if (listError) {
          console.warn("Telegram group photo cleanup listing failed", listError.message);
          return;
        }
        const stalePaths = (files || [])
          .filter((file: any) => file.name.startsWith(`${safeChatId}-`) && file.name !== keepFileName)
          .map((file: any) => `telegram-chats/${file.name}`);
        if (!stalePaths.length) return;
        const { error: removeError } = await db.storage.from("community-media").remove(stalePaths);
        if (removeError) console.warn("Telegram group photo cleanup failed", removeError.message);
      } catch (cleanupError) {
        console.warn("Telegram group photo cleanup failed", cleanupError);
      }
    };

    // При каждом открытии списка сверяем текущий file_unique_id Telegram с сохранённым.
    // Новый ID означает новую фотографию и автоматически создаёт новый URL для приложения.
    const cacheTelegramChatPhoto = async (chatId: string, chatPhoto: any): Promise<string | null> => {
      try {
        const safeChatId = chatId.replace(/[^0-9-]/g, "");
        if (!safeChatId) return null;
        const fileId = String(chatPhoto?.big_file_id || chatPhoto?.small_file_id || "");
        const fileUniqueId = String(chatPhoto?.big_file_unique_id || chatPhoto?.small_file_unique_id || "");
        if (!fileId || !fileUniqueId) {
          console.info("Telegram group photo is not available in getChat", {
            chatId: safeChatId,
            hasPhoto: Boolean(chatPhoto),
            photoFields: chatPhoto && typeof chatPhoto === "object" ? Object.keys(chatPhoto) : [],
          });
          await removeStaleTelegramChatPhotos(safeChatId);
          return null;
        }

        const safeFileId = fileUniqueId.replace(/[^a-zA-Z0-9_-]/g, "");
        if (!safeFileId) return null;
        const fileName = `${safeChatId}-${safeFileId}.jpg`;
        const storagePath = `telegram-chats/${fileName}`;

        const { data: existingFiles, error: existingFilesError } = await db.storage.from("community-media")
          .list("telegram-chats", { search: fileName });
        if (!existingFilesError && existingFiles?.some((file: any) => file.name === fileName)) {
          const { data: existingUrl } = db.storage.from("community-media").getPublicUrl(storagePath);
          if (existingUrl?.publicUrl) {
            await removeStaleTelegramChatPhotos(safeChatId, fileName);
            return existingUrl.publicUrl;
          }
        }

        const fileResponse = await fetch(
          `https://api.telegram.org/bot${verifiedBotToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
          { signal: AbortSignal.timeout(10000) },
        );
        const filePayload = await fileResponse.json().catch(() => null);
        const filePath = filePayload?.ok === true ? filePayload.result?.file_path : null;
        const fileSize = Number(filePayload?.result?.file_size || 0);
        if (!filePath || (fileSize > 0 && fileSize > 8 * 1024 * 1024)) {
          console.warn("Telegram group photo file lookup failed", {
            chatId: safeChatId,
            errorCode: filePayload?.error_code || null,
            description: filePayload?.description || null,
            hasFilePath: Boolean(filePath),
            fileSize,
          });
          return null;
        }

        const imageResponse = await fetch(
          `https://api.telegram.org/file/bot${verifiedBotToken}/${filePath}`,
          { signal: AbortSignal.timeout(15000) },
        );
        if (!imageResponse.ok) {
          console.warn("Telegram group photo download failed", { chatId: safeChatId, status: imageResponse.status });
          return null;
        }
        const imageBytes = new Uint8Array(await imageResponse.arrayBuffer());
        const isJpeg = imageBytes.length >= 3 &&
          imageBytes[0] === 0xff && imageBytes[1] === 0xd8 && imageBytes[2] === 0xff;
        if (!isJpeg || !imageBytes.length || imageBytes.length > 8 * 1024 * 1024) {
          console.warn("Telegram group photo has an unexpected file format", {
            chatId: safeChatId,
            contentType: imageResponse.headers.get("content-type") || null,
            size: imageBytes.length,
            isJpeg,
          });
          return null;
        }

        const { error: uploadError } = await db.storage.from("community-media").upload(
          storagePath,
          imageBytes,
          { contentType: "image/jpeg", upsert: true, cacheControl: "3600" },
        );
        if (uploadError) {
          console.warn("Telegram group photo storage failed", uploadError.message);
          return null;
        }
        await removeStaleTelegramChatPhotos(safeChatId, fileName);
        const { data: publicUrl } = db.storage.from("community-media").getPublicUrl(storagePath);
        return publicUrl?.publicUrl || null;
      } catch (photoError) {
        console.warn("Telegram group photo caching failed", photoError);
        return null;
      }
    };

    // Вызов SQL-функций с безопасной обработкой ошибок.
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

        if (error.code === "TX429") {
          throw new ApiError(
            429,
            "Слишком много действий. Попробуйте позже.",
          );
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
        const chunks: string[] = [];
        let remaining = message;
        while (remaining.length > 3900) {
          let splitAt = remaining.lastIndexOf("\n", 3900);
          if (splitAt < 1000) splitAt = 3900;
          chunks.push(remaining.slice(0, splitAt));
          remaining = remaining.slice(splitAt).replace(/^\n+/, "");
        }
        if (remaining) chunks.push(remaining);
        for (let index = 0; index < chunks.length; index++) {
          const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: adminChatId,
              text: chunks.length > 1 ? `[Часть ${index + 1}/${chunks.length}]\n${chunks[index]}` : chunks[index],
              disable_web_page_preview: true,
            }),
          });
          const telegramResult = await telegramResponse.json().catch(() => null);
          if (!telegramResponse.ok || telegramResult?.ok !== true) {
            console.error("[ADMIN REPORT DELIVERY FAILED]", { event: eventName, status: telegramResponse.status, errorCode: telegramResult?.error_code ?? null, description: telegramResult?.description ?? null });
            break;
          }
          console.info("[ADMIN REPORT SENT]", { event: eventName, messageId: telegramResult.result?.message_id ?? null, part: index + 1 });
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
      case "check_subscription": {
        data = { subscribed, channel: "@BendorX" };
        break;
      }


      case "community_website": {
        const communityId = positiveInteger(body.id);
        const { data: community, error } = await db.from("communities")
          .select("website_url").eq("id", communityId).eq("status", "approved").is("deleted_at", null).maybeSingle();
        if (error) throw new ApiError(500, "Не удалось загрузить ссылку на сайт.");
        data = { website_url: community?.website_url || "" };
        break;
      }

      case "active_promotions": {
        const now = new Date().toISOString();
        await db.from("promotions").update({ status: "expired" })
          .eq("status", "active").not("ends_at", "is", null).lte("ends_at", now);
        await db.from("promotions").update({ status: "failed" })
          .eq("status", "pending").lte("expires_at", now);
        const { data: active, error: activeError } = await db.from("promotions")
          .select("id,community_id,duration_days,slot_number,starts_at,ends_at,stars_amount,channel_title,channel_username,channel_link,channel_description,channel_kind,channel_avatar_path,community:communities(id,title,username,link,website_url,description,kind,avatar_path,card_theme,card_emoji,card_frame,clicks,status,deleted_at)")
          .eq("status", "active")
          .or("ends_at.is.null,ends_at.gt." + now)
          .order("slot_number", { ascending: true }).limit(5);
        if (activeError) {
          console.error("Active promotions lookup failed:", activeError.code);
          throw new ApiError(500, "Не удалось загрузить рекламные размещения");
        }
        const invalidPromotions = (active || []).filter((row: any) =>
          row.community && (row.community.status !== "approved" || Boolean(row.community.deleted_at))
        );
        if (invalidPromotions.length) {
          const { error: invalidPromotionError } = await db.from("promotions")
            .update({ status: "expired" }).in("id", invalidPromotions.map((row: any) => row.id)).eq("status", "active");
          if (invalidPromotionError) console.error("Invalid community promotions cleanup failed:", invalidPromotionError.code);
        }
        const visible = (active || []).filter((row: any) =>
          !row.community || (row.community.status === "approved" && !row.community.deleted_at)
        );
        data = visible.slice(0, 5);
        break;
      }

      case "promotion_invoice": {
        await rpc("tx_rate_limit_consume", { p_action: "promotion_invoice", p_actor: tid, p_limit: 5, p_window_seconds: 3600 });
        const durationDays = Number(body.duration_days);
        const prices: Record<number, number> = { 1: 50, 3: 120, 7: 250 };

        if (![1, 3, 7].includes(durationDays)) throw new ApiError(400, "Выберите доступный срок размещения.");
        const nowForSlots = new Date().toISOString();
        await db.from("promotions").update({ status: "expired" })
          .eq("status", "active").not("ends_at", "is", null).lte("ends_at", nowForSlots);
        await db.from("promotions").update({ status: "failed" })
          .eq("status", "pending").lte("expires_at", nowForSlots);
        const communityId = positiveInteger(body.community_id);
        const { data: community, error: communityError } = await db.from("communities")
          .select("id,title,owner_tid,status").eq("id", communityId).eq("status", "approved")
          .eq("owner_tid", tid).maybeSingle();
        if (communityError) throw new ApiError(500, "Не удалось проверить сообщество.");
        if (!community) throw new ApiError(403, "Можно продвигать только своё опубликованное сообщество.");

        try { await ensureWelcomeWebhook(verifiedBotToken); }
        catch (webhookError) {
          console.error("Payment webhook setup failed:", webhookError instanceof Error ? webhookError.message : "unknown");
          throw new ApiError(503, "Не удалось подготовить приём оплаты. Попробуйте ещё раз позже.");
        }
        const invoicePayload = "bendorx_promo_" + crypto.randomUUID();
        const starsAmount = prices[durationDays];
        const { data: order, error: orderError } = await db.from("promotions").insert({
          community_id: communityId, telegram_user_id: tid, duration_days: durationDays,
          stars_amount: starsAmount, invoice_payload: invoicePayload, status: "pending",
        }).select("id,slot_number").single();
        if (orderError || !order) {
          console.error("Promotion order insert failed:", orderError?.code, orderError?.message);
          if (String(orderError?.message || "").includes("PROMOTION_SLOTS_FULL") || orderError?.code === "23505") {
            throw new ApiError(409, "Все пять рекламных мест уже зарезервированы. Попробуйте немного позже.");
          }
          throw new ApiError(500, "Не удалось создать заказ на продвижение.");
        }
        const invoiceResponse = await fetch("https://api.telegram.org/bot" + verifiedBotToken + "/createInvoiceLink", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Продвижение в Bendor-X",
            description: "Размещение сообщества «" + cleanText(community.title, 90) + "» на " + durationDays + " дн.",
            payload: invoicePayload, currency: "XTR",
            prices: [{ label: "Продвижение на " + durationDays + " дн.", amount: starsAmount }],
          }),
        });
        const invoiceResult = await invoiceResponse.json().catch(() => null);
        if (!invoiceResponse.ok || invoiceResult?.ok !== true || !invoiceResult?.result) {
          await db.from("promotions").update({ status: "failed" }).eq("id", order.id);
          console.error("Telegram createInvoiceLink failed:", invoiceResult?.error_code ?? invoiceResponse.status);
          throw new ApiError(502, "Telegram не смог создать счёт. Попробуйте ещё раз.");
        }
        data = { invoice_url: invoiceResult.result, stars: starsAmount, duration_days: durationDays, slot_number: order.slot_number };
        break;
      }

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

        const candidates = await Promise.all((connected || []).map(async (chat: any) => {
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
        }));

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

      case "category_subscriptions_get": {
        const { data: rows, error: subscriptionError } = await db
          .from("category_subscriptions")
          .select("category_id,content_type")
          .eq("tid", tid);
        if (subscriptionError) {
          console.error("Category subscriptions lookup failed", subscriptionError.code);
          throw new ApiError(500, "Не удалось загрузить подписки на категории.");
        }
        data = {
          communities: (rows || []).filter((row: any) => row.content_type === "communities").map((row: any) => Number(row.category_id)),
          bots: (rows || []).filter((row: any) => row.content_type === "bots").map((row: any) => Number(row.category_id)),
        };
        break;
      }

      case "category_subscriptions_save": {
        const normalizeIds = (value: unknown) => Array.isArray(value)
          ? [...new Set(value.map((item) => Number(item)).filter((item) => Number.isSafeInteger(item) && item > 0))]
          : [];
        const communityCategoryIds = normalizeIds(body.community_category_ids);
        const botCategoryIds = normalizeIds(body.bot_category_ids);
        if (communityCategoryIds.length > 50 || botCategoryIds.length > 50) {
          throw new ApiError(400, "Можно выбрать не более 50 категорий в каждом разделе.");
        }
        data = await rpc("tx_save_category_subscriptions", {
          p_tid: tid,
          p_community_category_ids: communityCategoryIds,
          p_bot_category_ids: botCategoryIds,
        });
        break;
      }

      case "me": {
        data = await rpc("tx_me", {
          p_tid: tid,
        });

        break;
      }

      case "vote": {
        data = await rpc("tx_vote", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });

        break;
      }

      case "fav": {
        data = await rpc("tx_fav", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });

        break;
      }

      case "community_stats": {
        data = await rpc("tx_community_stats", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });
        break;
      }

      case "community_owner_status": {
        const communityId = positiveInteger(body.id);
        const { data: community, error: communityError } = await db.from("communities")
          .select("id,owner_verified,status,deleted_at")
          .eq("id", communityId)
          .maybeSingle();
        if (communityError) {
          console.error("Community owner status lookup failed", communityError.code);
          throw new ApiError(500, "Не удалось проверить статус владельца сообщества.");
        }
        if (!community || community.status !== "approved" || community.deleted_at) {
          throw new ApiError(404, "Сообщество больше недоступно.");
        }
        data = { id: community.id, owner_verified: Boolean(community.owner_verified) };
        break;
      }

      case "click": {
        const communityId = positiveInteger(body.id);

        // Не больше 60 кликов от одного пользователя за час.
        // Лимит хранится в Supabase и не сбрасывается при перезапуске API.
        await rpc("tx_rate_limit_consume", {
          p_action: "click",
          p_actor: tid,
          p_limit: 60,
          p_window_seconds: 3600,
        });

        await rpc("tx_track_click", {
          p_tid: tid,
          p_id: communityId,
        });

        data = true;
        break;
      }

      case "telegram_preview": {
        const username = cleanText(body.username, 32).replace(/^@/, "").toLowerCase();
        const requestedKind = cleanText(body.kind, 12) === "bot" ? "bot" : "";
        if (requestedKind === "bot" && !/bot$/i.test(username)) throw new ApiError(400, "Username Telegram-бота должен заканчиваться на bot.");
        const previewCacheKey = username + ":" + requestedKind;
        if (!/^[a-z0-9_]{4,32}$/.test(username)) {
          throw new ApiError(400, "Укажи корректный публичный username Telegram.");
        }

        // Повторное открытие недавно определённого сообщества не расходует лимит.
        const cachedPreview = telegramPreviewCache.get(previewCacheKey);
        if (cachedPreview && cachedPreview.expiresAt > Date.now()) {
          data = cachedPreview.data;
          break;
        }
        if (cachedPreview) telegramPreviewCache.delete(previewCacheKey);

        await rpc("tx_rate_limit_consume", {
          p_action: "telegram_preview",
          p_actor: tid,
          p_limit: 30,
          p_window_seconds: 3600,
        });

        const chatResponse = await fetch(
          `https://api.telegram.org/bot${verifiedBotToken}/getChat?chat_id=${encodeURIComponent("@" + username)}`,
        );
        const chatPayload = await chatResponse.json().catch(() => null);
        let chat: any = chatPayload?.ok === true && chatPayload?.result
          ? chatPayload.result
          : null;

        if (requestedKind === "bot") {
          // getChat не возвращает публичный профиль произвольного стороннего бота:
          // private-chat объект может содержать только технические поля и пустое описание.
          // Для ботов всегда читаем публичную карточку t.me, где Telegram показывает
          // настоящее имя и описание, независимо от результата getChat.
          chat = null;
        }

        // Публичную группу можно предварительно определить и без добавления бота.
        // Для ботов всегда используем метаданные публичной страницы t.me.
        if (!chat) {
          console.warn(
            "Telegram getChat failed; trying public page fallback",
            chatPayload?.error_code ?? chatResponse.status,
            chatPayload?.description ?? "",
          );

          // Декодируем HTML-сущности из Open Graph метаданных Telegram,
          // включая числовые коды вроде &#33; и шестнадцатеричные &#x21;.
          const decodeHtml = (value: string) => value.replace(
            /&(#(?:x[0-9a-f]+|[0-9]+)|amp|quot|apos|lt|gt|nbsp|ndash|mdash|hellip|copy|reg|trade);/gi,
            (entity, code: string) => {
              const key = code.toLowerCase();
              if (key.startsWith("#")) {
                const isHex = key.startsWith("#x");
                const point = Number.parseInt(key.slice(isHex ? 2 : 1), isHex ? 16 : 10);
                if (
                  Number.isInteger(point) &&
                  point >= 0 &&
                  point <= 0x10ffff &&
                  !(point >= 0xd800 && point <= 0xdfff)
                ) return String.fromCodePoint(point);
                return entity;
              }
              const named: Record<string, string> = {
                amp: "&", quot: '"', apos: "'", lt: "<", gt: ">",
                nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
                copy: "©", reg: "®", trade: "™",
              };
              return named[key] ?? entity;
            },
          );

          let publicTitle = "";
          let publicDescription = "";
          let publicImage = "";
          let pageDocumentTitle = "";

          // У страниц Telegram атрибуты meta могут идти в разном порядке.
          // Собираем данные с обеих публичных страниц, не прекращая поиск
          // после одного только заголовка: описание часто находится на /s/.
          for (const pageUrl of [
            `https://t.me/${encodeURIComponent(username)}`,
            `https://t.me/s/${encodeURIComponent(username)}`,
          ]) {
            try {
              const pageResponse = await fetch(pageUrl, {
                headers: { "User-Agent": "Mozilla/5.0 (compatible; BendorX/1.0)" },
                signal: AbortSignal.timeout(10000),
              });
              if (!pageResponse.ok) continue;

              const html = (await pageResponse.text()).slice(0, 2_000_000);
              const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
              const readMeta = (key: string) => {
                const tag = metaTags.find((item) =>
                  new RegExp(`(?:property|name)\\s*=\\s*["']${key}["']`, "i").test(item)
                );
                const contentMatch = tag?.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
                return decodeHtml(contentMatch?.[1] || contentMatch?.[2] || contentMatch?.[3] || "");
              };

              publicTitle = readMeta("og:title") || readMeta("twitter:title") || publicTitle;
              publicDescription = readMeta("og:description") || readMeta("description") || readMeta("twitter:description") || publicDescription;
              publicImage = readMeta("og:image") || readMeta("twitter:image") || publicImage;
              if (!pageDocumentTitle) {
                pageDocumentTitle = decodeHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
              }
              if (publicTitle && publicDescription) break;
            } catch (pageError) {
              console.warn("Telegram public metadata fallback failed", pageError);
            }
          }

          const normalizedPublicTitle = (publicTitle || pageDocumentTitle)
            .replace(/^Telegram:\s*/i, "")
            .replace(/^Contact(?:\s+|$)/i, "")
            .trim();
          const isGenericContactTitle = !normalizedPublicTitle ||
            /^@?[a-z0-9_]{4,32}$/i.test(normalizedPublicTitle) ||
            /^(?:telegram|contact)$/i.test(normalizedPublicTitle);
          if (isGenericContactTitle && !requestedKind) {
            throw new ApiError(422, "Не удалось получить данные этого сообщества. Проверь публичную ссылку Telegram.");
          }
          if (requestedKind === "bot" && isGenericContactTitle) {
            throw new ApiError(422, "Telegram не отдал название бота. Проверь username и попробуй ещё раз.");
          }

          const looksLikeChannel = /\bsubscriber/i.test(publicDescription);
          chat = {
            title: isGenericContactTitle ? "" : normalizedPublicTitle,
            description: publicDescription,
            username,
            type: requestedKind === "bot" ? "bot" : looksLikeChannel ? "channel" : "supergroup",
            public_image: publicImage,
          };
        }

        if (!["channel", "group", "supergroup", "bot"].includes(String(chat.type))) {
          throw new ApiError(422, "Эта ссылка ведёт не на канал или группу Telegram.");
        }

        // Telegram Bot API не всегда возвращает Chat.photo для публичных каналов.
        // Сначала пробуем штатный getFile, затем читаем og:image публичной страницы t.me.
        let avatarData: string | null = null;
        const toDataUrl = async (imageUrl: string, allowedHosts?: RegExp): Promise<string | null> => {
          try {
            const parsed = new URL(imageUrl);
            if (parsed.protocol !== "https:" || (allowedHosts && !allowedHosts.test(parsed.hostname))) return null;
            const imageResponse = await fetch(parsed.toString(), { signal: AbortSignal.timeout(10000) });
            const contentType = imageResponse.headers.get("content-type") || "";
            if (!imageResponse.ok || !contentType.toLowerCase().startsWith("image/")) return null;
            const declaredLength = Number(imageResponse.headers.get("content-length") || 0);
            if (declaredLength > 2 * 1024 * 1024) return null;
            const bytes = new Uint8Array(await imageResponse.arrayBuffer());
            if (!bytes.length || bytes.length > 2 * 1024 * 1024) return null;
            let binary = "";
            for (let offset = 0; offset < bytes.length; offset += 0x8000) {
              binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
            }
            return `data:${contentType.split(";")[0]};base64,${btoa(binary)}`;
          } catch (imageError) {
            console.warn("Telegram avatar image fetch failed", imageError);
            return null;
          }
        };

        if (!avatarData && chat.public_image) {
          avatarData = await toDataUrl(
            chat.public_image,
            /^(?:cdn\d*\.)?(?:telesco\.pe|cdn-telegram\.org|telegram\.org)$/i,
          );
        }

        const photoFileId = chat.photo?.big_file_id || chat.photo?.small_file_id;
        if (photoFileId) {
          try {
            const fileResponse = await fetch(
              `https://api.telegram.org/bot${verifiedBotToken}/getFile?file_id=${encodeURIComponent(photoFileId)}`,
            );
            const filePayload = await fileResponse.json().catch(() => null);
            const filePath = filePayload?.ok === true ? filePayload.result?.file_path : null;
            const fileSize = Number(filePayload?.result?.file_size || 0);
            if (filePath && (!fileSize || fileSize <= 2 * 1024 * 1024)) {
              avatarData = await toDataUrl(
                `https://api.telegram.org/file/bot${verifiedBotToken}/${filePath}`,
              );
            }
          } catch (photoError) {
            console.warn("Telegram Bot API photo download failed", photoError);
          }
        }

        // Fallback: публичная страница Telegram обычно содержит актуальный аватар в og:image.
        if (!avatarData) {
          try {
            const pageResponse = await fetch(`https://t.me/s/${encodeURIComponent(username)}`, {
              headers: { "User-Agent": "Mozilla/5.0 (compatible; BendorX/1.0)" },
              signal: AbortSignal.timeout(10000),
            });
            if (pageResponse.ok) {
              const html = (await pageResponse.text()).slice(0, 2_000_000);
              const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
              let imageUrl = "";
              for (const tag of metaTags) {
                if (!/property\s*=\s*["']og:image["']/i.test(tag) && !/name\s*=\s*["']twitter:image["']/i.test(tag)) continue;
                imageUrl = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1] || "";
                if (imageUrl) break;
              }
              if (imageUrl) {
                const absoluteImageUrl = new URL(imageUrl.replace(/&amp;/g, "&"), "https://t.me/").toString();
                avatarData = await toDataUrl(
                  absoluteImageUrl,
                  /^(?:cdn\d*\.)?(?:telesco\.pe|cdn-telegram\.org|telegram\.org)$/i,
                );
              }
            }
          } catch (previewError) {
            console.warn("Telegram public page avatar fallback failed", previewError);
          }
        }

        data = {
          title: cleanText(chat.title || "", 80),
          description: cleanText(chat.description || "", 500),
          username: cleanText(chat.username || username, 32),
          kind: chat.type === "bot" ? "bot" : chat.type === "channel" ? "channel" : "group",
          avatar_data: avatarData,
        };

        // Ограничиваем размер кэша и не храним крупные base64-аватары в памяти.
        for (const [key, entry] of telegramPreviewCache) {
          if (entry.expiresAt <= Date.now()) telegramPreviewCache.delete(key);
        }
        if (telegramPreviewCache.size >= TELEGRAM_PREVIEW_CACHE_MAX_ENTRIES) {
          const oldestKey = telegramPreviewCache.keys().next().value;
          if (oldestKey) telegramPreviewCache.delete(oldestKey);
        }
        const cacheData = {
          ...data,
          avatar_data: typeof avatarData === "string" && avatarData.length <= 350_000
            ? avatarData
            : null,
        };
        telegramPreviewCache.set(previewCacheKey, {
          expiresAt: Date.now() + TELEGRAM_PREVIEW_CACHE_TTL_MS,
          data: cacheData,
        });
        break;
      }

      case "submit_edit": {
        const communityId = positiveInteger(body.id);
        const categories = Array.isArray(body.categories)
          ? [...new Set(body.categories.map((value: unknown) => Number(value)).filter((value: number) => Number.isSafeInteger(value) && value > 0))]
          : [];
        if (categories.length < 1 || categories.length > 3) {
          throw new ApiError(400, "Выбери от 1 до 3 действующих категорий.");
        }
        const current = await rpc("tx_owner_community_edit_detail", { p_tid: tid, p_community_id: communityId }) as any;
        const avatar = typeof body.avatar_path === "string" ? body.avatar_path : "";
        if (avatar && avatar !== current.avatar_path) {
          const prefix = "a/" + tid + "/";
          if (!avatar.startsWith(prefix) || !/^[0-9a-f-]{36}\.jpg$/.test(avatar.slice(prefix.length))) {
            throw new ApiError(400, "Некорректное изображение");
          }
          const found: any = await db.storage.from("community-media").list("a/" + tid, { search: avatar.split("/")[2] });
          if (!found.data?.length) throw new ApiError(400, "Изображение не загружено, попробуйте ещё раз");
        }
        const submittedEditPayload = {
          title: cleanText(body.title, 80),
          description: cleanText(body.description, 500),
          kind: cleanText(body.kind, 12),
          category_ids: categories,
          avatar_path: avatar || null,
          website_url: cleanWebsiteUrl(body.website_url),
        };
        const { data: editCategoryRows, error: editCategoryError } = await db
          .from("categories").select("id,slug").in("id", categories).eq("active", true);
        if (editCategoryError || !editCategoryRows || editCategoryRows.length !== categories.length) {
          throw new ApiError(400, "Выбери действующие категории.");
        }
        const hasWrongEditCategoryScope = editCategoryRows.some((item: any) =>
          (submittedEditPayload.kind === "bot") !== String(item.slug || "").startsWith("bot-")
        );
        if (hasWrongEditCategoryScope) {
          throw new ApiError(400, submittedEditPayload.kind === "bot"
            ? "Для бота выбери категории из раздела «Категории ботов»."
            : "Категории ботов можно выбирать только для Telegram-ботов.");
        }
        if (submittedEditPayload.kind === "bot" && !/bot$/i.test(String(current.username || "").replace(/^@/, ""))) {
          throw new ApiError(400, "Username Telegram-бота должен заканчиваться на bot.");
        }
        data = await rpc("tx_submit_community_edit", {
          p_tid: tid,
          p_community_id: communityId,
          p_payload: submittedEditPayload,
        });

        // Отдельно сообщаем модераторам о новой редакции профиля.
        // Ошибка доставки не отменяет успешно созданную заявку.
        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const { data: community, error: communityError } = await db
              .from("communities")
              .select("id,title,description,username,link,kind,owner_tid")
              .eq("id", communityId)
              .eq("owner_tid", tid)
              .maybeSingle();
            if (communityError || !community) {
              console.error("Edit submission admin notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
            } else {
              const ownerLabel = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""].filter(Boolean).join(" ");
              const kindLabel = (value: string) => value === "bot" ? "Бот" : value === "channel" ? "Канал" : value === "supergroup" ? "Супергруппа" : "Группа / чат";
              const changedFields: string[] = [];
              if (String(community.title ?? "") !== submittedEditPayload.title) changedFields.push("название");
              if (String(community.description ?? "") !== submittedEditPayload.description) changedFields.push("описание");
              if (String(community.kind ?? "") !== submittedEditPayload.kind) changedFields.push("тип сообщества");
              const oldCategories = Array.isArray(current.category_ids) ? current.category_ids.map(Number).sort((a: number, b: number) => a - b) : [];
              const newCategories = [...submittedEditPayload.category_ids].sort((a, b) => a - b);
              if (JSON.stringify(oldCategories) !== JSON.stringify(newCategories)) changedFields.push("категории");
              if (String(current.avatar_path ?? "") !== String(submittedEditPayload.avatar_path ?? "")) changedFields.push("аватар");
              const changesLabel = changedFields.length ? changedFields.join(", ") : "изменения профиля";
              const message = [
                "📝 Новая заявка на редактирование профиля",
                "",
                `Пользователь: ${ownerLabel}`,
                `Telegram ID: ${tid}`,
                `Сообщество: ${cleanText(community.title, 80)}`,
                `Изменено: ${changesLabel}`,
                `Тип сообщества: ${kindLabel(submittedEditPayload.kind)}`,
                `Ссылка: ${cleanText(community.link || community.username, 200)}`,
                `Сообщество №: ${community.id}`,
                `Редакция №: ${data}`,
                "",
                "Статус: ожидает проверки"
              ].join("\n");
              const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true })
              });
              const telegramResult = await telegramResponse.json().catch(() => null);
              if (!telegramResponse.ok || telegramResult?.ok !== true) {
                console.error("Edit submission admin Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
              }
            }
          } catch (notificationError) {
            console.error("Edit submission admin Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; edit notifications are disabled");
        }
        break;
      }

      case "community_edit_detail": {
        data = await rpc("tx_owner_community_edit_detail", {
          p_tid: tid,
          p_community_id: positiveInteger(body.id),
        });
        break;
      }

      case "my_edits": {
        data = await rpc("tx_my_community_edits", { p_tid: tid });
        break;
      }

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
            .select("chat_id,chat_type").eq("chat_id", connectedChatId).eq("bot_status", "administrator").maybeSingle();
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
        const submittedUsername = cleanText(body.username, 40).replace(/^@/, "").toLowerCase();
        const submissionKind = cleanText(body.kind, 12);
        const { data: selectedCategoryRows, error: selectedCategoryError } = await db
          .from("categories").select("id,slug").in("id", categories).eq("active", true);
        if (selectedCategoryError || !selectedCategoryRows || selectedCategoryRows.length !== categories.length) {
          throw new ApiError(400, "Выбери действующие категории.");
        }
        const hasWrongCategoryScope = selectedCategoryRows.some((item: any) =>
          (submissionKind === "bot") !== String(item.slug || "").startsWith("bot-")
        );
        if (hasWrongCategoryScope) {
          throw new ApiError(400, submissionKind === "bot"
            ? "Для бота выбери категории из раздела «Категории ботов»."
            : "Категории ботов можно выбирать только для Telegram-ботов.");
        }
        if (submissionKind === "bot" && !/bot$/.test(submittedUsername)) {
          throw new ApiError(400, "Username Telegram-бота должен заканчиваться на bot.");
        }

        data = await rpc("tx_submit_multi", {
          p_tid: tid,
          p_username: cleanText(body.username, 40),
          p_title: cleanText(body.title, 80),
          p_desc: cleanText(body.description, 500),
          p_cats: categories,
          p_tags: tags,
          p_kind: cleanText(body.kind, 12),
        });

        // Resolve the submitted community ID. Support numeric and object RPC return shapes.
        let communityId = Number(
          typeof data === "object" && data !== null
            ? (data as any).id ?? (data as any).community_id
            : data
        );

        if (!Number.isSafeInteger(communityId) || communityId <= 0) {
          const { data: submittedCommunity, error: lookupError } = await db
            .from("communities")
            .select("id")
            .eq("owner_tid", tid)
            .eq("username", cleanText(body.username, 40))
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (lookupError || !submittedCommunity?.id) {
            console.error("Community submit lookup failed:", lookupError?.code ?? "NOT_FOUND");
            throw new ApiError(500, "Заявка создана, но не удалось найти её для сохранения оформления.");
          }
          communityId = Number(submittedCommunity.id);
        }

        if (privateChatId) {
          const { error: privateLinkError } = await db.from("communities")
            .update({ link: submittedLink }).eq("id", communityId).eq("owner_tid", tid);
          if (privateLinkError) {
            console.error("Private community invite link save failed:", privateLinkError.code);
            throw new ApiError(500, "Заявка создана, но не удалось сохранить пригласительную ссылку.");
          }
        }
        if (botVerifiedConnection) {
          const { data: verifiedCommunity, error: verificationError } = await db.from("communities")
            .update({ owner_verified: true })
            .eq("id", communityId)
            .eq("owner_tid", tid)
            .select("id")
            .maybeSingle();
          if (verificationError || !verifiedCommunity) {
            console.error("Bot owner verification save failed:", verificationError?.code ?? "NO_ROWS_UPDATED");
            throw new ApiError(500, "Заявка создана, но подтверждение владельца не сохранилось. Обратись в поддержку.");
          }
          const { error: verificationAuditError } = await db.from("audit_log").insert({
            actor_tid: tid,
            action: "community_owner_verified",
            target: "community:" + communityId,
            details: { source: "telegram_bot", chat_id: connectedChatId },
          });
          if (verificationAuditError) console.warn("Bot owner verification audit failed:", verificationAuditError.code);
        }

        // Сохраняем выбранный тип напрямую, даже если RPC tx_submit не записал p_kind.
        const communityKind = body.kind === "bot" ? "bot" : body.kind === "channel" ? "channel" : "group";
        const { error: designError, count: designCount } = await db
          .from("communities")
          .update({ card_theme: cardTheme, card_frame: cardFrame, card_emoji: cardEmoji, kind: communityKind, website_url: websiteUrl }, { count: "exact" })
          .eq("id", communityId)
          .eq("owner_tid", tid);

        if (designError || designCount === 0) {
          console.error("Community card design update failed:", designError?.code ?? "NO_ROWS_UPDATED");
          throw new ApiError(500, "Не удалось сохранить оформление карточки. Попробуйте отправить заявку ещё раз.");
        }

        const avatar = typeof body.avatar === "string" ? body.avatar : "";
        if (avatar) {
          if (!new RegExp(`^a/${tid}/[0-9a-f-]{36}\\.jpg$`).test(avatar)) throw new ApiError(400, "Некорректное изображение");
          const found: any = await db.storage.from("community-media").list(`a/${tid}`, { search: avatar.split("/")[2] });
          if (!found.data?.length) throw new ApiError(400, "Изображение не загружено, попробуйте ещё раз");
          const up = await db.from("communities").update({ avatar_path: avatar }).eq("id", communityId).eq("owner_tid", tid);
          if (up.error) console.error("avatar update error:", up.error.code);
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
              const kindLabel = submitted.kind === "bot" ? "Бот" : submitted.kind === "channel" ? "Канал"
                : submitted.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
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

        const { data: finalCommunity, error: finalCommunityError } = await db
          .from("communities")
          .select("status")
          .eq("id", communityId)
          .eq("owner_tid", tid)
          .maybeSingle();
        if (finalCommunityError || !finalCommunity) {
          throw new ApiError(500, "Сообщество добавлено, но не удалось проверить его статус.");
        }
        if (finalCommunity.status === "approved") {
          await sendCategorySubscriptionNotifications(communityId);
        }
        data = { id: communityId, status: finalCommunity.status, owner_verified: botVerifiedConnection };

        break;
      }

      case "queue": {
        const q = ((await rpc("tx_queue", { p_actor: tid })) ?? []) as Array<{ id: number }>;
        const edits = ((await rpc("tx_edit_queue", { p_actor: tid })) ?? []) as Array<Record<string, unknown>>;
        const m: any = q.length ? await db.from("communities").select("id,avatar_path,kind").in("id", q.map((x) => x.id)) : { data: [] };
        const mp = new Map((m.data ?? []).map((x: any) => [x.id, { avatar_path: x.avatar_path, kind: x.kind }]));
        const originalQueue = q.map((x) => {
          const extra = mp.get(x.id);
          return { ...x, type: "submission", avatar_path: extra?.avatar_path ?? null, kind: extra?.kind ?? x.kind ?? null };
        });

        const ownerIds = [...new Set([...originalQueue, ...edits]
          .map((item: any) => Number(item.owner_tid)).filter((id: number) => Number.isSafeInteger(id) && id > 0))];
        const { data: ownerProfiles, error: ownerProfilesError } = ownerIds.length
          ? await db.from("profiles").select("tid,photo_url").in("tid", ownerIds)
          : { data: [], error: null };
        if (ownerProfilesError) {
          console.error("Moderation owner photos lookup failed", ownerProfilesError.code);
          throw new ApiError(500, "Не удалось загрузить фотографии отправителей заявок");
        }
        const ownerPhotoMap = new Map((ownerProfiles ?? []).map((profile: any) => [Number(profile.tid), profile.photo_url ?? null]));
        const queueWithOwnerPhotos = originalQueue.map((item: any) => ({
          ...item, owner_photo_url: ownerPhotoMap.get(Number(item.owner_tid)) ?? null,
        }));
        const editsWithOwnerPhotos = edits.map((item: any) => ({
          ...item, owner_photo_url: ownerPhotoMap.get(Number(item.owner_tid)) ?? null,
        }));

        const { data: reportRows, error: reportsError } = await db.from("community_reports")
          .select("id,community_id,reporter_tid,category,description,created_at")
          .eq("status", "pending").order("created_at", { ascending: true }).limit(200);
        if (reportsError) {
          console.error("Community reports queue lookup failed", reportsError.code);
          throw new ApiError(500, "Не удалось загрузить жалобы");
        }
        const communityIds = [...new Set((reportRows ?? []).map((row: any) => Number(row.community_id)))];
        const reporterIds = [...new Set((reportRows ?? []).map((row: any) => Number(row.reporter_tid)))];
        const [{ data: reportCommunities, error: reportCommunitiesError }, { data: initialReporters, error: reportersError }] = await Promise.all([
          communityIds.length ? db.from("communities").select("id,title,username,link,description,kind,avatar_path").in("id", communityIds) : Promise.resolve({ data: [], error: null }),
          reporterIds.length ? db.from("profiles").select("tid,name,username,photo_url").in("tid", reporterIds) : Promise.resolve({ data: [], error: null }),
        ]);
        // Постепенно подгружаем фото и для старых жалоб, если их ещё нет в профиле.
        const reportersWithoutPhotos = (initialReporters ?? []).filter((profile: any) => !profile.photo_url).slice(0, 10);
        if (reportersWithoutPhotos.length) {
          await Promise.all(reportersWithoutPhotos.map((profile: any) =>
            cacheTelegramProfilePhoto(Number(profile.tid))
          ));
        }
        const { data: reporters, error: refreshedReportersError } = reporterIds.length
          ? await db.from("profiles").select("tid,name,username,photo_url").in("tid", reporterIds)
          : { data: [], error: null };
        if (refreshedReportersError) {
          console.error("Community reports reporter photos refresh failed", refreshedReportersError.code);
        }
        if (reportCommunitiesError || reportersError) {
          console.error("Community reports details lookup failed", reportCommunitiesError?.code ?? reportersError?.code);
          throw new ApiError(500, "Не удалось загрузить подробности жалоб");
        }
        const communityMap = new Map((reportCommunities ?? []).map((row: any) => [Number(row.id), row]));
        const reporterMap = new Map((reporters ?? []).map((row: any) => [Number(row.tid), row]));
        const categoryLabels: Record<string, string> = {
          spam: "Спам и навязчивая реклама",
          scam: "Мошенничество или обман",
          impersonation: "Фейковое сообщество или выдача себя за другое",
          dangerous: "Запрещённый или опасный контент",
          harassment: "Оскорбления и травля",
          broken_link: "Ссылка не работает или ведёт не туда",
          other: "Другая причина",
        };
        const reports = (reportRows ?? []).flatMap((row: any) => {
          const community: any = communityMap.get(Number(row.community_id));
          const reporter: any = reporterMap.get(Number(row.reporter_tid));
          if (!community) return [];
          return [{
            type: "report", id: row.id, report_id: row.id, community_id: row.community_id,
            title: community.title, username: community.username, link: community.link,
            description: community.description, kind: community.kind, avatar_path: community.avatar_path,
            category: row.category, category_label: categoryLabels[row.category] ?? row.category,
            report_description: row.description, at: row.created_at,
            reporter: reporter?.name ?? "Пользователь Telegram",
            reporter_username: reporter?.username ?? null, reporter_photo_url: reporter?.photo_url ?? null, reporter_tid: row.reporter_tid,
          }];
        });
        data = [...reports, ...queueWithOwnerPhotos, ...editsWithOwnerPhotos];
        break;
      }

      case "report_submit": {
        const communityId = positiveInteger(body.community_id);
        const category = cleanText(body.category, 32).toLowerCase();
        const allowedCategories = new Set(["spam", "scam", "impersonation", "dangerous", "harassment", "broken_link", "other"]);
        if (!allowedCategories.has(category)) throw new ApiError(400, "Выбери причину из списка.");
        const description = category === "other" ? cleanText(body.description, 500) : "";
        if (category === "other" && description.length < 3) {
          throw new ApiError(400, "Опиши причину жалобы минимум тремя символами.");
        }

        const { data: community, error: communityError } = await db.from("communities")
          .select("id,title,username,link,status,deleted_at,owner_tid")
          .eq("id", communityId).maybeSingle();
        if (communityError) {
          console.error("Community report target lookup failed", communityError.code);
          throw new ApiError(500, "Не удалось проверить сообщество.");
        }
        if (!community || community.status !== "approved" || community.deleted_at) {
          throw new ApiError(404, "Это сообщество больше недоступно для жалоб.");
        }

        // Обновляем фото отправителя по Telegram ID, подтверждённому подписью initData.
        // Отсутствие фото не блокирует отправку жалобы.
        await cacheTelegramProfilePhoto(tid);

        const { data: report, error: reportError } = await db.from("community_reports")
          .insert({ community_id: communityId, reporter_tid: tid, category, description })
          .select("id,created_at").single();
        if (reportError) {
          if (reportError.code === "23505") throw new ApiError(409, "Ты уже отправил жалобу на это сообщество. Она находится на рассмотрении.");
          console.error("Community report insert failed", reportError.code);
          throw new ApiError(500, "Не удалось сохранить жалобу. Попробуй позже.");
        }

        const categoryLabels: Record<string, string> = {
          spam: "Спам и навязчивая реклама",
          scam: "Мошенничество или обман",
          impersonation: "Фейковое сообщество или выдача себя за другое",
          dangerous: "Запрещённый или опасный контент",
          harassment: "Оскорбления и травля",
          broken_link: "Ссылка не работает или ведёт не туда",
          other: "Другая причина",
        };
        const reporterLabel = [displayName, user.username ? "@" + cleanText(user.username, 32) : ""].filter(Boolean).join(" ");
        const communityLink = community.username ? "https://t.me/" + cleanText(community.username, 32) : cleanText(community.link, 200);
        const message = [
          "🚩 Новая жалоба на сообщество",
          "",
          "Жалоба №: " + report.id,
          "Сообщество: " + cleanText(community.title, 80),
          "Ссылка: " + (communityLink || "не указана"),
          "ID сообщества: " + community.id,
          "Причина: " + categoryLabels[category],
          ...(description ? ["Описание: " + description] : []),
          "",
          "Отправитель: " + (reporterLabel || "Пользователь Telegram"),
          "Telegram ID отправителя: " + tid,
          "Дата: " + new Date(report.created_at).toLocaleString("ru-RU", { timeZone: "UTC" }) + " UTC",
          "",
          "Статус: ожидает рассмотрения. Сообщество не изменено.",
        ].join("\n");
        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true }),
            });
            const telegramResult = await telegramResponse.json().catch(() => null);
            if (!telegramResponse.ok || telegramResult?.ok !== true) {
              console.error("Community report Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
            }
          } catch (notificationError) {
            console.error("Community report Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; community report saved to moderation queue only");
        }
        data = { id: report.id, created_at: report.created_at };
        break;
      }

      case "report_resolve": {
        const reportId = positiveInteger(body.report_id);
        const status = cleanText(body.status, 16).toLowerCase();
        const reviewComment = cleanText(body.comment, 500);
        const action = cleanText(body.community_action || "none", 16).toLowerCase();
        const actionComment = cleanText(body.action_comment, 500);
        if (!["resolved", "dismissed"].includes(status)) throw new ApiError(400, "Некорректный статус жалобы.");
        if (!["none", "freeze", "delete"].includes(action)) throw new ApiError(400, "Некорректное действие с сообществом.");
        if (status === "dismissed" && action !== "none") throw new ApiError(400, "При отклонении жалобы нельзя менять сообщество.");
        if (["freeze", "delete"].includes(action) && actionComment.length < 3) {
          throw new ApiError(400, "Укажи обоснование выбранного действия (минимум 3 символа).");
        }

        const resolved = await rpc("tx_resolve_report", {
          p_actor: tid,
          p_report_id: reportId,
          p_status: status,
          p_comment: reviewComment || null,
          p_action: action,
          p_action_comment: actionComment || null,
        }) as Record<string, any>;

        // Жалоба с действием «Удалить» перемещает сообщество в архив.
        // Фотографию сохраняем для возможного восстановления администратором.

        const categoryLabels: Record<string, string> = {
          spam: "Спам и навязчивая реклама",
          scam: "Мошенничество или обман",
          impersonation: "Фейковое сообщество или выдача себя за другое",
          dangerous: "Запрещённый или опасный контент",
          harassment: "Оскорбления и травля",
          broken_link: "Ссылка не работает или ведёт не туда",
          other: "Другая причина",
        };
        const communityTitle = cleanText(resolved.community_title, 100) || "Сообщество";
        const communityUsername = cleanText(resolved.username, 40).replace(/^@/, "");
        const communityLink = communityUsername ? "https://t.me/" + communityUsername : cleanText(resolved.link, 200);
        const reporterTid = Number(resolved.reporter_tid);
        const moderatorName = cleanText(resolved.actor_name, 80) || "Модератор";
        const moderatorUsername = cleanText(resolved.actor_username, 32).replace(/^@/, "");
        const roleLabel = resolved.actor_role === "master_admin" ? "главный администратор"
          : resolved.actor_role === "admin" ? "администратор" : "модератор";
        const moderatorLabel = [moderatorName, moderatorUsername ? "@" + moderatorUsername : ""].filter(Boolean).join(" ");
        const actionLabels: Record<string, string> = {
          none: "Сообщество оставлено без изменений",
          freeze: "Сообщество временно заморожено и скрыто из каталога",
          delete: "Сообщество перемещено в архив удалённых. Администратор сможет его восстановить",
        };
        const actionLine = status === "resolved" ? actionLabels[action] : "";

        if (Number.isSafeInteger(reporterTid) && reporterTid > 0) {
          const notificationTitle = status === "resolved" ? "Жалоба принята" : "Жалоба отклонена";
          const notificationBody = [
            "Ваша жалоба №" + resolved.id + " на сообщество «" + communityTitle + "» рассмотрена.",
            "Решение: " + (status === "resolved" ? "жалоба принята" : "жалоба отклонена") + ".",
            ...(actionLine ? ["Действие: " + actionLine + "."] : []),
            ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
            ...(reviewComment ? ["Комментарий модератора: " + reviewComment] : []),
          ].join(" ");
          const { error: notificationInsertError } = await db.from("notifications").insert({
            tid: reporterTid, title: notificationTitle, body: notificationBody,
          });
          if (notificationInsertError) console.warn("Community report in-app notification failed", notificationInsertError.code);
        }

        if (Number.isSafeInteger(reporterTid) && reporterTid > 0) {
          const userMessage = [
            "📩 Ваша жалоба рассмотрена", "",
            "Жалоба №: " + resolved.id,
            "Сообщество: " + communityTitle,
            "Решение: " + (status === "resolved" ? "жалоба принята" : "жалоба отклонена"),
            ...(actionLine ? ["Действие: " + actionLine] : []),
            ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
            ...(reviewComment ? ["", "Комментарий модератора: " + reviewComment] : []),
            "", "Спасибо, что помогаете поддерживать порядок в Bender X.",
          ].join("\n");
          try {
            const userResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: reporterTid, text: userMessage, disable_web_page_preview: true }),
            });
            const userResult = await userResponse.json().catch(() => null);
            if (!userResponse.ok || userResult?.ok !== true) {
              console.warn("Community report reporter notification failed", {
                error_code: userResult?.error_code ?? userResponse.status, reporter_tid: reporterTid,
              });
            }
          } catch (notificationError) {
            console.warn("Community report reporter notification failed", notificationError);
          }
        }

        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          const reporterName = cleanText((await db.from("profiles").select("name").eq("tid", reporterTid).maybeSingle()).data?.name, 80) || "Пользователь Telegram";
          const reporterUsername = "";
          const adminMessage = [
            status === "resolved" ? "✅ Жалоба принята" : "❌ Жалоба отклонена", "",
            "Жалоба №: " + resolved.id,
            "Сообщество: " + communityTitle,
            ...(communityLink ? ["Ссылка: " + communityLink] : []),
            "Категория: " + (categoryLabels[resolved.category] || resolved.category),
            "Отправитель: " + reporterName + (reporterUsername ? " @" + reporterUsername : ""),
            "Telegram ID отправителя: " + reporterTid, "",
            ...(actionLine ? ["Действие: " + actionLine] : []),
            ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
            "Решение принял: " + roleLabel + " " + moderatorLabel,
            ...(reviewComment ? ["Комментарий к жалобе: " + reviewComment] : ["Комментарий к жалобе: не оставлен"]),
            "Дата: " + new Date(resolved.resolved_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow", hour12: false }) + " МСК",
          ].join("\n");
          try {
            const adminResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: adminChatId, text: adminMessage, disable_web_page_preview: true }),
            });
            const adminResult = await adminResponse.json().catch(() => null);
            if (!adminResponse.ok || adminResult?.ok !== true) {
              console.error("Community report resolution admin notification failed", adminResult?.error_code ?? adminResponse.status);
            }
          } catch (notificationError) {
            console.error("Community report resolution admin notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; report resolution admin notification is disabled");
        }

        data = { id: reportId, status, review_comment: reviewComment, action, action_comment: actionComment };
        break;
      }

      case "moderate_edit": {
        const revisionId = positiveInteger(body.revision_id);
        const moderationStatus = cleanText(body.status, 12).toLowerCase();
        const moderationReason = cleanText(body.reason, 300);

        // Сравниваем исходный профиль с заявленной редакцией до применения решения.
        let beforeEdit: any = null;
        let proposedEdit: any = null;
        try {
          const { data: revisionRow, error: revisionError } = await db
            .from("community_edit_revisions")
            .select("community_id,payload")
            .eq("id", revisionId)
            .maybeSingle();
          if (revisionError) console.warn("Edit report revision lookup failed", revisionError.code);
          if (revisionRow) {
            proposedEdit = revisionRow.payload ?? null;
            const { data: originalCommunity, error: originalError } = await db
              .from("communities")
              .select("id,title,description,kind,category_ids,avatar_path")
              .eq("id", revisionRow.community_id)
              .maybeSingle();
            if (originalError) console.warn("Edit report original community lookup failed", originalError.code);
            beforeEdit = originalCommunity;
          }
        } catch (diffLookupError) {
          console.warn("Edit report diff lookup failed", diffLookupError);
        }

        const result = await rpc("tx_review_community_edit", {
          p_actor: tid,
          p_revision_id: revisionId,
          p_status: moderationStatus,
          p_reason: moderationReason,
        }) as any;

        const ownerTid = Number(result?.owner_tid);
        const communityId = Number(result?.community_id);
        let community: any = null;
        let moderatorProfile: any = null;
        try {
          const [communityResult, moderatorResult] = await Promise.all([
            Number.isSafeInteger(communityId) && communityId > 0
              ? db.from("communities").select("id,title,username,link,kind").eq("id", communityId).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            db.from("profiles").select("role").eq("tid", tid).maybeSingle(),
          ]);
          community = communityResult.data;
          moderatorProfile = moderatorResult.data;
          if (communityResult.error) console.warn("Edit moderation community lookup failed", communityResult.error.code);
          if (moderatorResult.error) console.warn("Edit moderation staff lookup failed", moderatorResult.error.code);
        } catch (lookupError) {
          console.warn("Edit moderation notification lookup failed", lookupError);
        }

        if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
          const title = cleanText(result?.title || community?.title || "вашего сообщества", 80);
          const message = moderationStatus === "approved"
            ? [
                "✅ Изменения профиля одобрены!",
                "",
                `Изменения сообщества «${title}» прошли модерацию и опубликованы в каталоге BendorX.`,
              ].join("\n")
            : [
                "❌ Изменения профиля отклонены",
                "",
                `Изменения сообщества «${title}» не прошли модерацию.`,
                "",
                `Причина: ${moderationReason || "не указана"}`,
                "",
                "Исправьте замечания и отправьте изменения повторно."
              ].join("\n");
          try {
            const response = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: ownerTid, text: message, disable_web_page_preview: true }),
            });
            const telegramResult = await response.json().catch(() => null);
            if (!response.ok || telegramResult?.ok !== true) {
              console.warn("Community edit owner notification failed", telegramResult?.error_code ?? response.status);
            }
          } catch (notificationError) {
            console.warn("Community edit owner notification failed", notificationError);
          }
        }

        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId && community) {
          try {
            const role = String(moderatorProfile?.role || "").toLowerCase();
            const roleLabel = ["master_admin", "admin", "administrator"].includes(role) ? "администратор" : "модератор";
            const moderatorLabel = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""].filter(Boolean).join(" ");
            const changedFields: string[] = [];
            if (beforeEdit && proposedEdit) {
              if (String(beforeEdit.title ?? "") !== String(proposedEdit.title ?? "")) changedFields.push("название");
              if (String(beforeEdit.description ?? "") !== String(proposedEdit.description ?? "")) changedFields.push("описание");
              if (String(beforeEdit.kind ?? "") !== String(proposedEdit.kind ?? "")) changedFields.push("тип сообщества");
              const oldCategories = [...(beforeEdit.category_ids ?? [])].map(Number).sort((a: number, b: number) => a - b);
              const newCategories = [...(proposedEdit.category_ids ?? [])].map(Number).sort((a: number, b: number) => a - b);
              if (JSON.stringify(oldCategories) !== JSON.stringify(newCategories)) changedFields.push("категории");
              if (String(beforeEdit.avatar_path ?? "") !== String(proposedEdit.avatar_path ?? "")) changedFields.push("аватар");
            }
            const changesLine = changedFields.length
              ? `Изменено: ${changedFields.join(", ")}`
              : "Изменённые поля: не удалось определить";
            const message = moderationStatus === "approved"
              ? [
                  "✅ Редакция профиля одобрена",
                  "",
                  `Сообщество: ${cleanText(community.title, 80)}`,
                  changesLine,
                  `Сообщество №: ${community.id}`,
                  `Одобрил: ${roleLabel} ${moderatorLabel}`,
                ].join("\n")
              : [
                  "❌ Редакция профиля отклонена",
                  "",
                  `Сообщество: ${cleanText(community.title, 80)}`,
                  changesLine,
                  `Сообщество №: ${community.id}`,
                  `Отклонил: ${roleLabel} ${moderatorLabel}`,
                  `Причина: ${moderationReason || "не указана"}`,
                ].join("\n");
            const response = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true }),
            });
            const telegramResult = await response.json().catch(() => null);
            if (!response.ok || telegramResult?.ok !== true) {
              console.error("Edit moderation admin Telegram notification failed", telegramResult?.error_code ?? response.status);
            }
          } catch (notificationError) {
            console.error("Edit moderation admin Telegram notification failed", notificationError);
          }
        } else if (!adminChatId) {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; edit moderation reports are disabled");
        }

        data = result;
        break;
      }

      case "stats": {
        data = await rpc("tx_stats", {
          p_actor: tid,
        });

        break;
      }

      case "moderate": {
        const applicationId = positiveInteger(body.id);
        const moderationStatus = cleanText(body.status, 12).toLowerCase();
        const moderationReason = cleanText(body.reason, 300);

        await rpc("tx_moderate", {
          p_actor: tid,
          p_id: applicationId,
          p_status: moderationStatus,
          p_reason: moderationReason,
        });

        // После успешного решения модерации уведомляем владельца публикации
        // в личные сообщения. Недоступность Telegram-уведомления не отменяет решение.
        if (["approved", "rejected"].includes(moderationStatus)) {
          try {
            const [{ data: moderatedCommunity, error: communityError },
              { data: moderatorProfile, error: moderatorError }] = await Promise.all([
              db.from("communities")
                .select("id,title,username,kind,owner_tid")
                .eq("id", applicationId)
                .maybeSingle(),
              db.from("profiles")
                .select("role")
                .eq("tid", tid)
                .maybeSingle(),
            ]);

            if (communityError || !moderatedCommunity) {
              console.error("Moderation notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
            } else {
              if (moderatorError) {
                console.warn("Moderation notification: moderator profile unavailable", moderatorError.code);
              }
              const kindLabel = moderatedCommunity.kind === "bot" ? "бот" : moderatedCommunity.kind === "channel" ? "канал" : "группу / чат";
              const publicationTitle = cleanText(moderatedCommunity.title, 80);
              const publicationLink = cleanText(moderatedCommunity.username, 40);
              const ownerTid = Number(moderatedCommunity.owner_tid);

              if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
                const userMessage = moderationStatus === "approved"
                  ? [
                      "🎉 Ваша публикация одобрена!",
                      "",
                      `Ваш ${kindLabel} «${publicationTitle}» успешно прошёл модерацию и теперь доступен в каталоге Bender X.`,
                      publicationLink ? `Открыть: https://t.me/${publicationLink.replace(/^@/, "")}` : "",
                      "",
                      "Спасибо, что развиваетесь вместе с нами! 🚀",
                    ].filter(Boolean).join("\n")
                  : [
                      "❌ Ваша публикация отклонена",
                      "",
                      `К сожалению, ${kindLabel} «${publicationTitle}» не прошёл модерацию.`,
                      "",
                      `Причина: ${moderationReason || "не указана"}`,
                      "",
                      "Исправьте замечания и отправьте публикацию повторно.",
                    ].join("\n");

                const userTelegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    chat_id: ownerTid,
                    text: userMessage,
                    disable_web_page_preview: true,
                  }),
                });
                const userTelegramResult = await userTelegramResponse.json().catch(() => null);
                if (!userTelegramResponse.ok || userTelegramResult?.ok !== true) {
                  console.warn("Publication owner Telegram notification failed", {
                    error_code: userTelegramResult?.error_code ?? userTelegramResponse.status,
                    owner_tid: ownerTid,
                  });
                }
              } else {
                console.warn("Publication owner Telegram notification skipped: owner_tid is missing", applicationId);
              }

              // Сохраняем существующее уведомление в закрытый чат администраторов.
              const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
              if (adminChatId) {
                const role = String(moderatorProfile?.role || "").toLowerCase();
                const roleLabel = ["master_admin", "admin", "administrator"].includes(role)
                  ? "администратор"
                  : "модератор";
                const moderatorLabel = [
                  displayName,
                  user.username ? `@${cleanText(user.username, 32)}` : "",
                ].filter(Boolean).join(" ");
                const adminMessage = moderationStatus === "approved"
                  ? [
                      "✅ Заявка одобрена",
                      "",
                      `Заявка №: ${moderatedCommunity.id}`,
                      `Название: ${publicationTitle}`,
                      `Тип: ${kindLabel}`,
                      `Одобрил: ${roleLabel} ${moderatorLabel}`,
                    ].join("\n")
                  : [
                      "❌ Заявка отклонена",
                      "",
                      `Заявка №: ${moderatedCommunity.id}`,
                      `Название: ${publicationTitle}`,
                      `Тип: ${kindLabel}`,
                      `Отклонил: ${roleLabel} ${moderatorLabel}`,
                      `Причина: ${moderationReason || "не указана"}`,
                    ].join("\n");

                const adminTelegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    chat_id: adminChatId,
                    text: adminMessage,
                    disable_web_page_preview: true,
                  }),
                });
                const adminTelegramResult = await adminTelegramResponse.json().catch(() => null);
                if (!adminTelegramResponse.ok || adminTelegramResult?.ok !== true) {
                  console.error("Moderation admin Telegram notification failed", {
                    status: adminTelegramResponse.status,
                    errorCode: adminTelegramResult?.error_code ?? null,
                    description: adminTelegramResult?.description ?? null,
                  });
                }
              } else {
                console.error("[ADMIN REPORT NOT SENT] BENDORX_ADMIN_CHAT_ID is missing", { event: "publication_moderated" });
              }
            }
          } catch (notificationError) {
            console.error("Moderation Telegram notification failed", notificationError);
          }
        }


        if (moderationStatus === "approved") {
          await sendCategorySubscriptionNotifications(applicationId);
        }

        data = true;
        break;
      }

      case "promotion_admin_list": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) throw new ApiError(403, "Доступно только администраторам.");
        const now = new Date().toISOString();
        await db.from("promotions").update({ status: "expired" }).eq("status", "active").not("ends_at", "is", null).lte("ends_at", now);
        await db.from("promotions").update({ status: "failed" }).eq("status", "pending").lte("expires_at", now);
        const { data: rows, error } = await db.from("promotions")
          .select("id,community_id,telegram_user_id,duration_days,stars_amount,status,created_at,paid_at,starts_at,ends_at,slot_number,channel_title,channel_username,channel_link,allow_paid_replacement,preempted_by_promotion_id,return_slot_number,preempted_at,community:communities(id,title,username,link,website_url,description,kind,avatar_path,card_theme,card_emoji,card_frame,clicks,status,deleted_at)")
          .order("created_at", { ascending: false }).limit(100);
        if (error) throw new ApiError(500, "Не удалось загрузить управление баннерами.");
        data = rows ?? [];
        break;
      }
      case "promotion_admin_create": {
        const { data: adminProfile, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !adminProfile || adminProfile.banned || !["master_admin", "admin"].includes(adminProfile.role)) throw new ApiError(403, "Добавлять баннеры могут только администраторы.");
        const communityId = positiveInteger(body.community_id);
        const durationDays = Number(body.duration_days);
        if (![0, 1, 3, 7].includes(durationDays)) throw new ApiError(400, "Выберите срок 1, 3, 7 дней или навсегда.");
        const { data: community, error: communityError } = await db.from("communities")
          .select("id,title,username,kind,status,deleted_at").eq("id", communityId).eq("status", "approved").is("deleted_at", null).maybeSingle();
        if (communityError) throw new ApiError(500, "Не удалось проверить сообщество.");
        if (!community) throw new ApiError(400, "Можно добавить только одобренное и активное сообщество.");
        const now = new Date();
        const { data: created, error } = await db.from("promotions").insert({
          community_id: communityId, telegram_user_id: tid, duration_days: durationDays, stars_amount: 0,
          invoice_payload: "bendorx_admin_manual_" + crypto.randomUUID(), status: "active",
          allow_paid_replacement: body.allow_paid_replacement === true,
          paid_at: now.toISOString(), starts_at: now.toISOString(),
          ends_at: durationDays === 0 ? null : new Date(now.getTime() + durationDays * 86400000).toISOString(),
        }).select("id,slot_number").single();
        if (error || !created) {
          const message = String(error?.message || "");
          if (message.includes("PROMOTION_ADMIN_SLOT_OCCUPIED")) throw new ApiError(409, "Четвёртая позиция уже занята рекламой. Освободите её, чтобы добавить админский баннер.");
          if (error?.code === "23505" || message.includes("PROMOTION_SLOTS_FULL")) throw new ApiError(409, "Все пять рекламных мест заняты.");
          throw new ApiError(500, "Не удалось добавить баннер.");
        }
        const actor = await getAdminActorLabel();
        const communityTitle = cleanText(community.title, 100) || "Сообщество";
        const username = cleanText(community.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : "";
        const kindLabel = community.kind === "bot" ? "Бот"
          : community.kind === "channel" ? "Канал"
          : community.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
        const durationLabel = durationDays === 0 ? "Навсегда" : durationDays + " дн.";
        await sendAdminReport("promotion_added", [
          "📣 Администратор добавил баннер",
          "",
          "Сообщество: " + communityTitle,
          "Тип: " + kindLabel,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "Размещение №: " + created.id,
          "Рекламный слот: " + (created.slot_number ?? "не указан"),
          "Срок: " + durationLabel,
          "Разрешено временное замещение платной покупкой: " + (body.allow_paid_replacement === true ? "да" : "нет"),
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));
        data = created;
        break;
      }
      case "promotion_admin_update": {
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) throw new ApiError(403, "Редактировать баннеры могут только администраторы.");
        const promotionId = positiveInteger(body.id);
        const adjustDays = Number(body.adjust_days ?? 0);
        const forever = body.forever === true;
        const setDurationDays = Number(body.set_duration_days ?? 7);
        if (!Number.isInteger(adjustDays) || adjustDays < -3650 || adjustDays > 3650) throw new ApiError(400, "Корректировка должна быть целым числом от −3650 до 3650 дней.");
        if (!Number.isInteger(setDurationDays) || setDurationDays < 1 || setDurationDays > 3650) throw new ApiError(400, "Новый срок должен быть от 1 до 3650 дней.");
        const { data: current, error: currentError } = await db.from("promotions")
          .select("id,starts_at,ends_at,duration_days,status").eq("id", promotionId).maybeSingle();
        if (currentError || !current || current.status !== "active") throw new ApiError(404, "Активное размещение не найдено.");
        const now = new Date();
        const startsAt = current.starts_at || now.toISOString();
        let nextEndsAt: string | null = null;
        let nextDurationDays = 0;
        if (!forever) {
          const baseEnd = current.ends_at ? new Date(current.ends_at).getTime() : now.getTime() + setDurationDays * 86400000;
          const nextEnd = current.ends_at ? baseEnd + adjustDays * 86400000 : baseEnd;
          if (!Number.isFinite(nextEnd) || nextEnd <= now.getTime()) {
            throw new ApiError(400, "После вычитания дней срок размещения закончится. Уменьшите корректировку.");
          }
          nextEndsAt = new Date(nextEnd).toISOString();
          nextDurationDays = Math.max(1, Math.ceil((nextEnd - new Date(startsAt).getTime()) / 86400000));
        }
        const { error } = await db.from("promotions").update({
          duration_days: nextDurationDays,
          ends_at: nextEndsAt,
        }).eq("id", promotionId).eq("status", "active");
        if (error) throw new ApiError(500, "Не удалось обновить срок баннера.");
        data = true;
        break;
      }

      case "promotion_remove": {
        const { data: promotionActor, error: promotionActorError } = await db.from("profiles")
          .select("role").eq("tid", tid).maybeSingle();
        if (promotionActorError) throw new ApiError(500, "Не удалось проверить права администратора.");
        if (!["master_admin", "admin"].includes(String(promotionActor?.role || "").toLowerCase())) {
          throw new ApiError(403, "Управлять главными баннерами могут только администраторы.");
        }
        const promotionId = positiveInteger(body.id);
        const { data: target, error: targetError } = await db.from("promotions")
          .select("id,channel_avatar_path").eq("id", promotionId).maybeSingle();
        if (targetError) throw new ApiError(500, "Не удалось найти размещение.");
        if (!target) throw new ApiError(404, "Размещение уже удалено.");
        const { error: deleteError } = await db.from("promotions").delete().eq("id", promotionId);
        if (deleteError) {
          console.error("Promotion delete failed:", deleteError.code);
          throw new ApiError(500, "Не удалось удалить размещение из баннера.");
        }
        if (target.channel_avatar_path) {
          const { error: mediaError } = await db.storage.from("community-media").remove([target.channel_avatar_path]);
          if (mediaError) console.error("Promotion avatar cleanup failed:", mediaError.message);
        }
        const actor = await getAdminActorLabel();
        await sendAdminReport("promotion_removed", [
          "🧹 Рекламное размещение удалено из баннера",
          "",
          "Размещение №: " + promotionId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));
        data = true;
        break;
      }

      case "upload_url": {
        await rpc("tx_rate_limit_consume", { p_action: "upload", p_actor: tid, p_limit: 10, p_window_seconds: 3600 });
        const path = `a/${tid}/${crypto.randomUUID()}.jpg`;
        const signed: any = await db.storage.from("community-media").createSignedUploadUrl(path);
        if (signed.error || !signed.data) {
          console.error("signed upload error:", signed.error?.message);
          throw new ApiError(500, "Не удалось подготовить загрузку изображения. Проверьте, что выполнена миграция 004.");
        }
        data = { path, token: signed.data.token };
        break;
      }
      case "unvote": {
        await rpc("tx_rate_limit_consume", { p_action: "unvote", p_actor: tid, p_limit: 20, p_window_seconds: 3600 });
        data = await rpc("tx_unvote", { p_tid: tid, p_id: positiveInteger(body.id) });
        break;
      }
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

      case "suggestion_create": {
        const message = String(body.message ?? "")
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, " ")
          .trim();
        if (!message) throw new ApiError(400, "Напиши, что ты хотел бы улучшить или добавить.");
        const username = cleanText(user.username, 32).replace(/^@/, "");
        const { data: suggestion, error: suggestionError } = await db.from("improvement_suggestions")
          .insert({ user_tid: tid, username: username || null, display_name: cleanText(displayName, 120) || null, message })
          .select("id,created_at")
          .single();
        if (suggestionError || !suggestion) {
          console.error("Improvement suggestion save failed", suggestionError?.code);
          throw new ApiError(500, "Не удалось сохранить предложение. Попробуй ещё раз.");
        }
        const userLabel = cleanText(displayName, 120) || "Пользователь Telegram";
        const profileLink = username ? `https://t.me/${username}` : `tg://user?id=${tid}`;
        const sentAt = new Date(suggestion.created_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК";
        await sendAdminReport("improvement_suggestion", [
          "💡 НОВОЕ ПРЕДЛОЖЕНИЕ ПО УЛУЧШЕНИЮ BENDOR-X",
          "",
          `Обращение №${suggestion.id}`,
          `Пользователь: ${userLabel}`,
          `Username: ${username ? "@" + username : "не указан"}`,
          `Профиль: ${profileLink}`,
          `Telegram ID: ${tid}`,
          "",
          "ТЕКСТ ПРЕДЛОЖЕНИЯ:",
          message,
          "",
          `Время отправки: ${sentAt}`,
        ].join("\n"));
        data = { id: suggestion.id, created_at: suggestion.created_at };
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
          .select("id,status,updated_at").eq("id", ticketId).eq("user_tid", tid).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");

        // Пауза считается по последнему сообщению, а updated_at используется
        // только как атомарный маркер, чтобы параллельные ответы не дублировали отчёт.
        const { data: lastMessage, error: lastMessageError } = await db.from("support_messages")
          .select("created_at").eq("ticket_id", ticketId)
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (lastMessageError) throw new ApiError(500, "Не удалось проверить историю переписки.");

        const { data: saved, error: saveError } = await db.from("support_messages")
          .insert({ ticket_id: ticketId, sender_tid: tid, sender_role: "user", body: message })
          .select("id,created_at").single();
        if (saveError) throw new ApiError(500, "Не удалось отправить сообщение.");

        const shouldNotifyAfterPause = shouldNotifySupportCounterpart(lastMessage?.created_at);
        const shouldReopen = ["waiting_user", "resolved", "closed"].includes(ticket.status);
        let updateQuery = db.from("support_tickets").update({
          updated_at: saved.created_at,
          ...(shouldReopen ? { status: "open", closed_at: null } : {}),
        }).eq("id", ticketId).eq("user_tid", tid);
        updateQuery = ticket.updated_at
          ? updateQuery.eq("updated_at", ticket.updated_at)
          : updateQuery.is("updated_at", null);
        const { data: activityClaim, error: updateError } = await updateQuery.select("id").maybeSingle();
        if (updateError) throw new ApiError(500, "Сообщение отправлено, но обращение не обновилось.");

        // Только запрос, который атомарно обновил маркер активности, может уведомить staff.
        const shouldNotifyStaff = Boolean(activityClaim) && shouldNotifyAfterPause;
        if (shouldNotifyStaff) {
          await sendAdminReport("support_user_reply", [
            "🔔 Пользователь возобновил переписку в обращении",
            "",
            "Обращение №" + ticketId,
            "Это продолжение переписки, не новое обращение.",
            "Пользователь: " + displayName + (user.username ? " @" + cleanText(user.username, 32) : ""),
            "Telegram ID: " + tid,
            "",
            message,
          ].join("\n"));
        }
        data = {
          id: saved.id,
          created_at: saved.created_at,
          status: activityClaim && shouldReopen ? "open" : ticket.status,
        };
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
          .select("id,user_tid,status,updated_at").eq("id", ticketId).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");
        if (ticket.status !== "in_progress") {
          throw new ApiError(409, "Сначала нажми «В работу», чтобы ответить пользователю.");
        }

        // Тот же пятиминутный интервал действует и для ответов поддержки.
        const { data: lastMessage, error: lastMessageError } = await db.from("support_messages")
          .select("created_at").eq("ticket_id", ticketId)
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (lastMessageError) throw new ApiError(500, "Не удалось проверить историю переписки.");

        const { data: saved, error: saveError } = await db.from("support_messages")
          .insert({ ticket_id: ticketId, sender_tid: tid, sender_role: "staff", body: message })
          .select("id,created_at").single();
        if (saveError) throw new ApiError(500, "Не удалось отправить ответ.");

        const shouldNotifyAfterPause = shouldNotifySupportCounterpart(lastMessage?.created_at);
        const shouldReopen = ["resolved", "closed"].includes(ticket.status);
        let updateQuery = db.from("support_tickets").update({
          updated_at: saved.created_at,
          ...(shouldReopen ? { status: "open", closed_at: null } : {}),
        }).eq("id", ticketId);
        updateQuery = ticket.updated_at
          ? updateQuery.eq("updated_at", ticket.updated_at)
          : updateQuery.is("updated_at", null);
        const { data: activityClaim, error: updateError } = await updateQuery.select("id").maybeSingle();
        if (updateError) throw new ApiError(500, "Ответ отправлен, но обращение не обновилось.");

        // Уведомление пользователю создаём только после паузы и только один раз
        // на конкурентную группу сообщений. Используется существующий центр уведомлений.
        const shouldNotifyUser = Boolean(activityClaim) && shouldNotifyAfterPause;
        if (shouldNotifyUser) {
          const { error: notificationError } = await db.from("notifications").insert({
            tid: Number(ticket.user_tid),
            title: "Ответ техподдержки",
            body: "В обращении №" + ticketId + " появился новый ответ. Открой техподдержку, чтобы продолжить переписку.",
          });
          if (notificationError) console.warn("Support reply notification failed", notificationError.code);
        }
        data = {
          id: saved.id,
          created_at: saved.created_at,
          status: activityClaim && shouldReopen ? "open" : ticket.status,
        };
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
          .select("id,user_tid,status").eq("id", ticketId).maybeSingle();
        if (ticketError || !ticket) throw new ApiError(404, "Обращение не найдено.");

        // Не повторяем системные события при повторном нажатии на уже установленный статус.
        let statusChanged = ticket.status !== status;
        if (statusChanged) {
          const now = new Date().toISOString();
          const { data: updatedTicket, error: updateError } = await db.from("support_tickets").update({
            status, updated_at: now, closed_at: ["resolved", "closed"].includes(status) ? now : null,
          }).eq("id", ticketId).eq("status", ticket.status).select("id").maybeSingle();
          if (updateError) throw new ApiError(500, "Не удалось изменить статус обращения.");
          if (!updatedTicket) {
            const { data: latestTicket, error: latestError } = await db.from("support_tickets")
              .select("status").eq("id", ticketId).maybeSingle();
            if (latestError || latestTicket?.status !== status) {
              throw new ApiError(409, "Обращение одновременно изменилось. Обнови список и попробуй ещё раз.");
            }
            // Другой сотрудник уже выполнил этот переход — не отправляем второй отчёт.
            statusChanged = false;
          }
        }

        // В закрытый чат модерации отправляем отдельное событие только при реальном взятии обращения в работу.
        if (status === "in_progress" && statusChanged) {
          const actorLabel = await getAdminActorLabel();
          const actionLabel = ["resolved", "closed"].includes(ticket.status)
            ? "вернул обращение в работу"
            : "взял обращение в работу";
          await sendAdminReport("support_ticket_taken", [
            "🛠 Обращение №" + ticketId + " — " + actionLabel,
            "",
            "Сотрудник: " + actorLabel.role + " " + actorLabel.label,
            "Telegram ID: " + tid,
            "Время: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          ].join("\n"));
        }

        if (statusChanged && ["resolved", "closed"].includes(status)) {
          const { error: noteError } = await db.from("notifications").insert({
            tid: Number(ticket.user_tid), title: "Обращение закрыто",
            body: "Обращение №" + ticketId + " отмечено как решённое. Если вопрос остался, открой его и напиши нам снова.",
          });
          if (noteError) console.warn("Support status notification failed", noteError.code);
        }
        data = { id: ticketId, status, status_changed: statusChanged };
        break;
      }

      case "admin_set_owner_verified": {
        const communityId = positiveInteger(body.id);
        const verified = body.verified === true;
        const { data: actor, error: actorError } = await db.from("profiles")
          .select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin"].includes(actor.role)) {
          throw new ApiError(403, "Изменять подтверждение владельца может только администратор.");
        }
        const { data: community, error: updateError } = await db.from("communities")
          .update({ owner_verified: verified })
          .eq("id", communityId)
          .select("id,owner_verified")
          .maybeSingle();
        if (updateError || !community) throw new ApiError(updateError ? 500 : 404, "Не удалось изменить подтверждение владельца.");
        const { error: auditError } = await db.from("audit_log").insert({
          actor_tid: tid,
          action: verified ? "community_owner_verified" : "community_owner_unverified",
          target: "community:" + communityId,
          details: { source: "admin_panel" },
        });
        if (auditError) console.warn("Owner verification audit failed:", auditError.code);
        data = { id: community.id, owner_verified: Boolean(community.owner_verified) };
        break;
      }

      case "admin_community_insights": {
        const communityId = positiveInteger(body.id);
        const { data: actor, error: actorError } = await db.from("profiles")
          .select("role,banned").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) {
          throw new ApiError(403, "Недостаточно прав");
        }
        const [{ data: community, error: communityError },
          { count: clicksAll, error: clicksAllError },
          { count: clicksWeek, error: clicksWeekError },
          { count: votesAll, error: votesError },
          { count: reportsCount, error: reportsError },
          { data: auditRows, error: auditError }] = await Promise.all([
          db.from("communities").select("id,clicks").eq("id", communityId).maybeSingle(),
          db.from("community_click_events").select("id", { count: "exact", head: true }).eq("community_id", communityId),
          db.from("community_click_events").select("id", { count: "exact", head: true }).eq("community_id", communityId).gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
          db.from("votes").select("community_id", { count: "exact", head: true }).eq("community_id", communityId).eq("valid", true),
          db.from("community_reports").select("id", { count: "exact", head: true }).eq("community_id", communityId),
          db.from("audit_log").select("id,action,details,created_at,actor_tid").eq("target", "community:" + communityId).order("id", { ascending: false }).limit(12),
        ]);
        if (communityError || !community) throw new ApiError(404, "Сообщество не найдено");
        if (clicksAllError || clicksWeekError || votesError) throw new ApiError(500, "Не удалось загрузить статистику сообщества");
        if (reportsError && reportsError.code !== "42P01") console.warn("Community reports count unavailable:", reportsError.code);
        if (auditError) console.warn("Community audit history unavailable:", auditError.code);
        const rows = auditRows ?? [];
        const actorIds = [...new Set(rows.map((row: any) => Number(row.actor_tid)).filter((value: number) => Number.isSafeInteger(value) && value > 0))];
        const { data: actorProfiles } = actorIds.length
          ? await db.from("profiles").select("tid,name,username,role").in("tid", actorIds)
          : { data: [] };
        const profileMap = new Map((actorProfiles ?? []).map((profile: any) => [Number(profile.tid), profile]));
        const actionLabels: Record<string, string> = {
          community_frozen: "Сообщество заморожено",
          community_archived: "Сообщество перемещено в архив",
          community_restored: "Сообщество восстановлено",
          community_permanently_purged: "Сообщество удалено окончательно",
          community_admin_edit: "Администратор изменил профиль",
          community_edit_submit: "Отправлено изменение профиля",
          community_edit_approved: "Изменения профиля одобрены",
          community_edit_rejected: "Изменения профиля отклонены",
          community_owner_verified: "Владелец сообщества подтверждён",
          community_owner_unverified: "Подтверждение владельца отключено",
        };
        data = {
          clicks_all: Number(clicksAll ?? community.clicks ?? 0),
          clicks_week: Number(clicksWeek ?? 0),
          votes_all: Number(votesAll ?? 0),
          reports_count: Number(reportsCount ?? 0),
          history: rows.map((row: any) => {
            const profile: any = profileMap.get(Number(row.actor_tid));
            const details = row.details && typeof row.details === "object" ? row.details : {};
            const actorName = profile?.name || (profile?.username ? "@" + profile.username : "");
            const actorRole = profile?.role === "master_admin" ? "главный администратор"
              : profile?.role === "moderator" ? "модератор" : "администратор";
            const label = row.action === "admin_submit_approved"
              ? (actorName ? actorRole.charAt(0).toLocaleUpperCase("ru-RU") + actorRole.slice(1) + " " + actorName + " одобрил заявку"
                : "Администратор одобрил заявку")
              : actionLabels[row.action] || cleanText(row.action, 80);
            return {
              id: row.id,
              label,
              at: row.created_at,
              actor: row.action === "admin_submit_approved" ? "" : actorName || profile?.role || "",
              reason: cleanText(details.reason || "", 300),
            };
          }),
        };
        break;
      }

      case "admin_edit_community": {
        const communityId = positiveInteger(body.id);
        const title = cleanText(body.title, 80).trim();
        const description = cleanText(body.description, 500).trim();
        const kind = cleanText(body.kind, 20);
        const reason = cleanText(body.reason, 500).trim();
        const categories = Array.isArray(body.categories) ? [...new Set(body.categories.map((value: unknown) => positiveInteger(value)).filter(Boolean))] : [];
        if (title.length < 2) throw new ApiError(400, "Название должно содержать минимум 2 символа.");
        if (reason.length < 3) throw new ApiError(400, "Укажи причину административного изменения.");
        if (!["channel", "group", "supergroup", "bot"].includes(kind)) throw new ApiError(400, "Некорректный тип сообщества.");
        if (categories.length < 1 || categories.length > 3) throw new ApiError(400, "Выбери от 1 до 3 категорий.");
        const { data: actor, error: actorError } = await db.from("profiles").select("role,banned,name,username").eq("tid", tid).maybeSingle();
        if (actorError || !actor || actor.banned || !["master_admin", "admin", "moderator"].includes(actor.role)) throw new ApiError(403, "Недостаточно прав");
        const { data: current, error: currentError } = await db.from("communities")
          .select("id,title,description,kind,category_id,category_ids,avatar_path,username,link,website_url,status,deleted_at")
          .eq("id", communityId).maybeSingle();
        if (currentError || !current) throw new ApiError(404, "Сообщество не найдено");
        if (current.deleted_at || current.status === "deleted") throw new ApiError(400, "Сначала восстанови сообщество из архива.");
        if (kind === "bot" && !/bot$/i.test(String(current.username || "").replace(/^@/, ""))) throw new ApiError(400, "Username Telegram-бота должен заканчиваться на bot.");
        const { data: validCategories, error: categoriesError } = await db.from("categories").select("id").in("id", categories).eq("active", true);
        if (categoriesError || (validCategories ?? []).length !== categories.length) throw new ApiError(400, "Выбрана недействующая категория.");
        const avatarPath = body.avatar_path === undefined ? current.avatar_path : (String(body.avatar_path || "").trim() || null);
        if (avatarPath && avatarPath !== current.avatar_path && !new RegExp("^a/" + tid + "/[0-9a-f-]{36}\\.jpg$", "i").test(avatarPath)) {
          throw new ApiError(400, "Некорректный путь фотографии.");
        }
        const changes = {
          title, description, kind,
          category_id: categories[0],
          category_ids: categories,
          avatar_path: avatarPath,
          website_url: cleanWebsiteUrl(body.website_url),
        };
        const { data: updatedCommunity, error: updateError } = await db.from("communities")
          .update(changes)
          .eq("id", communityId)
          .is("deleted_at", null)
          .select("id,title,description,kind,category_id,category_ids,avatar_path,website_url")
          .maybeSingle();
        if (updateError || !updatedCommunity) {
          console.error("Admin community edit was not confirmed:", {
            communityId,
            code: updateError?.code ?? null,
            message: updateError?.message ?? "NO_ROW_UPDATED",
          });
          throw new ApiError(updateError ? 500 : 409, "Изменения не сохранены. Сообщество не было обновлено — отчёт не отправлен.");
        }
        const changedFields = Object.keys(changes).filter((key) => {
          const before = (current as any)[key];
          const after = (updatedCommunity as any)[key];
          if (Array.isArray(before) || Array.isArray(after)) return JSON.stringify(before ?? []) !== JSON.stringify(after ?? []);
          return String(before ?? "") !== String(after ?? "");
        });
        if (!changedFields.length) {
          throw new ApiError(409, "Введённые данные совпадают с текущими. Ничего не изменено, отчёт не отправлен.");
        }
        const { error: auditError } = await db.from("audit_log").insert({
          actor_tid: tid,
          action: "community_admin_edit",
          target: "community:" + communityId,
          details: { title, reason, changed_fields: changedFields },
        });
        if (auditError) console.error("Admin community edit audit write failed:", auditError.code);
        const actorName = cleanText(actor.name || actor.username || String(tid), 80);
        const communityLink = current.username ? "https://t.me/" + cleanText(current.username, 40).replace(/^@/, "") : cleanText(current.link, 200);
        const changedFieldLabels: Record<string, string> = {
          title: "название",
          description: "описание",
          kind: "тип сообщества",
          category_id: "категория",
          category_ids: "категории",
          avatar_path: "фотография",
        };
        const changedSummary = [...new Set(changedFields.map((field) => changedFieldLabels[field] || field))];
        await sendAdminReport("community_admin_edit", [
          "✏️ Администратор изменил профиль сообщества",
          "",
          "Сообщество: " + title,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "Изменено: " + (changedSummary.length ? changedSummary.join(", ") : "проверка и сохранение профиля"),
          "Причина: " + reason,
          "",
          "Кто выполнил: " + actor.role + " " + actorName,
          "Telegram ID: " + tid,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
        ].join("\n"));
        data = { id: communityId, ...updatedCommunity };
        break;
      }

      case "admin_freeze": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину заморозки (минимум 3 символа).");
        const frozen = await rpc("tx_admin_freeze_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        }) as Record<string, any>;
        const [{ data: community }, actor] = await Promise.all([
          db.from("communities").select("id,title,username,link,kind").eq("id", communityId).maybeSingle(),
          getAdminActorLabel(),
        ]);
        const communityTitle = cleanText(frozen?.title || community?.title, 100) || "Сообщество";
        const username = cleanText(community?.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : cleanText(community?.link, 200);
        const kindLabel = community?.kind === "bot" ? "Бот" : community?.kind === "channel" ? "Канал" : community?.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
        await sendAdminReport("community_frozen", [
          "🧊 Сообщество заморожено",
          "",
          "Сообщество: " + communityTitle,
          "Тип: " + kindLabel,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Причина: " + reason,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          "Статус: заморожено и скрыто из каталога",
        ].join("\n"));
        data = true;
        break;
      }
      case "admin_delete": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину удаления (минимум 3 символа).");
        const { data: communityBeforeDelete } = await db.from("communities")
          .select("id,title,username,link,kind").eq("id", communityId).maybeSingle();
        const deleted = await rpc("tx_admin_delete_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        }) as Record<string, any>;
        const actor = await getAdminActorLabel();
        const communityTitle = cleanText(deleted?.title || communityBeforeDelete?.title, 100) || "Сообщество";
        const username = cleanText(communityBeforeDelete?.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : cleanText(communityBeforeDelete?.link, 200);
        const kindLabel = communityBeforeDelete?.kind === "bot" ? "Бот" : communityBeforeDelete?.kind === "channel" ? "Канал" : communityBeforeDelete?.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
        await sendAdminReport("community_archived", [
          "🗑 Сообщество перемещено в архив",
          "",
          "Сообщество: " + communityTitle,
          "Тип: " + kindLabel,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Причина: " + reason,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          "Статус: архивировано; доступно для восстановления",
        ].join("\n"));
        // Архивирование сохраняет медиа для возможного восстановления.
        data = true;
        break;
      }
      case "admin_purge": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину окончательного удаления (минимум 3 символа).");
        const purged = await rpc("tx_admin_purge_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        }) as Record<string, any>;
        if (purged?.avatar_path) {
          const { error: mediaError } = await db.storage.from("community-media").remove([purged.avatar_path]);
          if (mediaError) console.error("Community avatar cleanup after permanent purge failed:", mediaError.message);
        }
        const actor = await getAdminActorLabel();
        const communityTitle = cleanText(purged?.title, 100) || "Сообщество";
        const username = cleanText(purged?.username, 40).replace(/^@/, "");
        const communityLink = username ? "https://t.me/" + username : "";
        await sendAdminReport("community_permanently_purged", [
          "❌ Сообщество удалено окончательно",
          "",
          "Сообщество: " + communityTitle,
          ...(communityLink ? ["Ссылка: " + communityLink] : []),
          "ID сообщества: " + communityId,
          "",
          "Кто выполнил: " + actor.role + " " + actor.label,
          "Telegram ID: " + tid,
          "Причина: " + reason,
          "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
          "Статус: удалено без возможности восстановления",
        ].join("\n"));
        data = true;
        break;
      }
      case "admin_restore": {
        const communityId = positiveInteger(body.id);
        const reason = cleanText(body.reason, 500);
        if (reason.length < 3) throw new ApiError(400, "Укажи причину восстановления (минимум 3 символа).");

        // Сначала выполняем восстановление. Уведомление отправляется отдельно
        // и не отменяет успешное действие, если Telegram временно недоступен.
        await rpc("tx_admin_restore_with_reason", {
          p_actor: tid, p_id: communityId, p_reason: reason,
        });

        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const [{ data: restoredCommunity, error: communityError },
              { data: restorerProfile, error: profileError }] = await Promise.all([
              db.from("communities")
                .select("id,title,username,link,kind")
                .eq("id", communityId)
                .maybeSingle(),
              db.from("profiles")
                .select("name,username,role")
                .eq("tid", tid)
                .maybeSingle(),
            ]);

            if (communityError || !restoredCommunity) {
              console.error("Community restore notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
            } else {
              if (profileError) {
                console.warn("Community restore notification: restorer profile lookup failed", profileError.code);
              }

              const role = String(restorerProfile?.role || "").toLowerCase();
              const roleLabel = role === "master_admin" ? "главный администратор"
                : ["admin", "administrator"].includes(role) ? "администратор"
                : "модератор";
              const restorerName = cleanText(restorerProfile?.name || displayName, 80);
              const restorerUsername = cleanText(restorerProfile?.username || user.username || "", 32).replace(/^@/, "");
              const restorerLabel = [restorerName, restorerUsername ? "@" + restorerUsername : ""]
                .filter(Boolean).join(" ");
              const communityTitle = cleanText(restoredCommunity.title, 100) || "Без названия";
              const communityUsername = cleanText(restoredCommunity.username, 40).replace(/^@/, "");
              const communityLink = communityUsername
                ? "https://t.me/" + communityUsername
                : cleanText(restoredCommunity.link, 200);
              const kindLabel = restoredCommunity.kind === "bot" ? "Бот" : restoredCommunity.kind === "channel" ? "Канал"
                : restoredCommunity.kind === "supergroup" ? "Супергруппа" : "Группа / чат";
              const message = [
                "♻️ Сообщество восстановлено",
                "",
                "Сообщество: " + communityTitle,
                "Тип: " + kindLabel,
                ...(communityLink ? ["Ссылка: " + communityLink] : []),
                "ID сообщества: " + restoredCommunity.id,
                "",
                "Кто восстановил: " + (restorerLabel || "Администратор"),
                "Роль: " + roleLabel,
                "Telegram ID: " + tid,
                "Дата: " + new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) + " МСК",
                "Причина: " + reason,
                "",
                "Статус: Сообщество восстановлено",
              ].join("\n");

              const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: adminChatId,
                  text: message,
                  disable_web_page_preview: true,
                }),
              });
              const telegramResult = await telegramResponse.json().catch(() => null);
              if (!telegramResponse.ok || telegramResult?.ok !== true) {
                console.error("Community restore Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
              }
            }
          } catch (notificationError) {
            console.error("Community restore Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; community restore notification is disabled");
        }

        data = true;
        break;
      }
      case "admin_list": {
        const [activeCommunities, deletedCommunities] = await Promise.all([
          rpc("tx_admin_communities", { p_actor: tid, p_deleted: false }),
          rpc("tx_admin_communities", { p_actor: tid, p_deleted: true }),
        ]) as [Array<Record<string, any>>, Array<Record<string, any>>];
        data = [...(activeCommunities ?? []), ...(deletedCommunities ?? [])].sort((a, b) => {
          const priority = (item: Record<string, any>) =>
            item.status === "frozen" || item.status === "deleted" || Boolean(item.deleted_at) ? 0 : 1;
          const priorityDiff = priority(a) - priority(b);
          if (priorityDiff) return priorityDiff;
          const time = (item: Record<string, any>) =>
            Date.parse(item.admin_action_at || item.deleted_at || item.created_at || "") || 0;
          return time(b) - time(a) || Number(b.id) - Number(a.id);
        });
        break;
      }

      // Управление персоналом доступно исключительно master_admin.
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
