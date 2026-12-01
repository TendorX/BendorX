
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

// Кэш публичных превью Telegram на время жизни Edge Function instance.
// Это снижает повторные обращения к Telegram; TTL ограничен 10 минутами.
const telegramPreviewCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
const TELEGRAM_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const TELEGRAM_PREVIEW_CACHE_MAX_ENTRIES = 200;
const ALLOWED_CARD_THEMES = new Set(['violet','ocean','sunset','emerald','ruby','gold','blue','midnight','crimson','coral','pink','lavender','ice','turquoise','lime','forest','amber','copper','graphite','plum','mint','sand','aurora','galaxy','tropical','default']);
const ALLOWED_CARD_FRAMES = new Set(['none','claws','thorns','chain','royal']);
const ALLOWED_CARD_EMOJIS = new Set(['✨','🔥','⚡','🚀','💎','🎮','👑','🌸','⭐','🦋','🐼','🎯','💫','🌙','🍀','🎧','🧩','❤️','☀️','🪐']);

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
          console.error("[ADMIN REPORT DELIVERY FAILED]", {
            event: eventName,
            status: telegramResponse.status,
            errorCode: telegramResult?.error_code ?? null,
            description: telegramResult?.description ?? null,
          });
        } else {
          console.info("[ADMIN REPORT SENT]", { event: eventName, messageId: telegramResult.result?.message_id ?? null });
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

      // Профиль пользователя, голосования, избранное и переходы.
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
        if (!/^[a-z0-9_]{4,32}$/.test(username)) {
          throw new ApiError(400, "Укажи корректный публичный username Telegram.");
        }

        // Повторное открытие недавно определённого сообщества не расходует лимит.
        const cachedPreview = telegramPreviewCache.get(username);
        if (cachedPreview && cachedPreview.expiresAt > Date.now()) {
          data = cachedPreview.data;
          break;
        }
        if (cachedPreview) telegramPreviewCache.delete(username);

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

        // Публичную группу можно предварительно определить и без добавления бота.
        // Если Bot API отказывает (например, 403), берём открытые метаданные t.me.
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
                return decodeHtml(tag?.match(/content\s*=\s*["']([^"']*)["']/i)?.[1] || "");
              };

              publicTitle = readMeta("og:title") || publicTitle;
              publicDescription = readMeta("og:description") || publicDescription;
              publicImage = readMeta("og:image") || publicImage;
              if (publicTitle) break;
            } catch (pageError) {
              console.warn("Telegram public metadata fallback failed", pageError);
            }
          }

          if (!publicTitle || /^(?:telegram|telegram: contact)$/i.test(publicTitle.trim())) {
            throw new ApiError(422, "Не удалось получить данные этого сообщества. Проверь публичную ссылку Telegram.");
          }

          const looksLikeChannel = /\bsubscriber/i.test(publicDescription);
          chat = {
            title: publicTitle.replace(/^Telegram:\s*/i, "").trim(),
            description: publicDescription,
            username,
            type: looksLikeChannel ? "channel" : "supergroup",
            public_image: publicImage,
          };
        }

        if (!["channel", "group", "supergroup"].includes(String(chat.type))) {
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
            /^(?:cdn\\d*\\.)?(?:telesco\\.pe|cdn-telegram\\.org|telegram\\.org)$/i,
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
          kind: chat.type === "channel" ? "channel" : "group",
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
          ...(data as Record<string, unknown>),
          avatar_data: typeof avatarData === "string" && avatarData.length <= 350_000
            ? avatarData
            : null,
        };
        telegramPreviewCache.set(username, {
          expiresAt: Date.now() + TELEGRAM_PREVIEW_CACHE_TTL_MS,
          data: cacheData,
        });
        break;
      }

      // Создание публикаций и редактирование профилей вынесены в отдельный модуль.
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

      // Техподдержка вынесена в отдельный доменный обработчик.
      case "support_list":
      case "support_create":
      case "support_reply":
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
