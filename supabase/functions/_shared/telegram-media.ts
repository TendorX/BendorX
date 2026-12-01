// deno-lint-ignore-file no-explicit-any

/**
 * Загрузка фотографий пользователей и Telegram-чатов в Supabase Storage.
 * Telegram file URL временные, поэтому изображения сохраняются в собственном Storage.
 */
// Получаем именно фотографию Telegram-профиля пользователя по его проверенному Telegram ID.
    // Сохраняем файл в собственном Storage: Telegram file URL временный.
export const cacheTelegramProfilePhoto = async (db: any, verifiedBotToken: string, userId: number): Promise<string | null> => {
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
    const removeStaleTelegramChatPhotos = async (db: any, chatId: string, keepFileName: string | null = null) => {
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
export const cacheTelegramChatPhoto = async (db: any, verifiedBotToken: string, chatId: string, chatPhoto: any): Promise<string | null> => {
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
          await removeStaleTelegramChatPhotos(db, safeChatId);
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
            await removeStaleTelegramChatPhotos(db, safeChatId, fileName);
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
