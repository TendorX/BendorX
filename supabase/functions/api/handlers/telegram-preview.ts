// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";

const telegramPreviewCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
const TELEGRAM_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const TELEGRAM_PREVIEW_CACHE_MAX_ENTRIES = 200;

type TelegramPreviewContext = {
  db: any;
  tid: number;
  body: any;
  user: any;
  verifiedBotToken: string;
  rpc: (name: string, params: Record<string, unknown>) => Promise<any>;
};

/** Получение и кэширование публичных превью Telegram-сообществ. */
export async function handleTelegramPreviewAction(
  action: string,
  { db, tid, body, user, verifiedBotToken, rpc }: TelegramPreviewContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      case "telegram_preview": {
        const username = cleanText(body.username, 32).replace(/^@/, "").toLowerCase();
        const requestedKind = cleanText(body.kind, 12) === "bot" ? "bot" : "";
        if (requestedKind === "bot" && !/bot$/i.test(username)) {
          throw new ApiError(400, "Username Telegram-бота должен заканчиваться на bot.");
        }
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
        if (requestedKind === "bot") chat = null;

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

          const normalizedPublicTitle = publicTitle.replace(/^Telegram:\s*/i, "").trim();
          const genericTitle = !normalizedPublicTitle || /^(?:telegram|telegram: contact|contact)$/i.test(normalizedPublicTitle)
            || /^@?[a-z0-9_]{4,32}$/i.test(normalizedPublicTitle);
          if (genericTitle) {
            throw new ApiError(422, requestedKind === "bot"
              ? "Telegram не отдал название бота. Проверь username и попробуй ещё раз."
              : "Не удалось получить данные этого сообщества. Проверь публичную ссылку Telegram.");
          }

          const looksLikeChannel = /\bsubscriber/i.test(publicDescription);
          chat = {
            title: normalizedPublicTitle,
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
          ...(data as Record<string, unknown>),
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

      // Создание публикаций и редактирование профилей вынесены в отдельный модуль.
    default:
      return { handled: false };
  }

  return { handled: true, data };
}
