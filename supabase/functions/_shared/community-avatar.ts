// deno-lint-ignore-file no-explicit-any

import { ApiError } from "./http.ts";

const MAX_COMMUNITY_AVATAR_BYTES = 8 * 1024 * 1024;
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

/** Проверяет фактический объект нового аватара, а не только его имя в Storage. */
export async function validateCommunityAvatarObject(db: any, path: string): Promise<void> {
  let result: any;
  try {
    result = await db.storage.from("community-media").download(path);
  } catch (error) {
    console.error("Community avatar download failed:", error);
    throw new ApiError(500, "Не удалось проверить загруженное изображение.");
  }

  const { data, error } = result ?? {};
  if (error) {
    if (String(error.statusCode ?? error.status ?? "") === "404" || /not found/i.test(String(error.message ?? ""))) {
      throw new ApiError(400, "Изображение не загружено, попробуйте ещё раз");
    }
    console.error("Community avatar download failed:", error.code ?? error.statusCode ?? "UNKNOWN");
    throw new ApiError(500, "Не удалось проверить загруженное изображение.");
  }

  if (!data || typeof data.size !== "number") {
    throw new ApiError(400, "Изображение не загружено, попробуйте ещё раз");
  }
  if (data.size < 1 || data.size > MAX_COMMUNITY_AVATAR_BYTES) {
    throw new ApiError(400, "Размер фотографии не должен превышать 8 МБ.");
  }
  if (typeof data.type === "string" && data.type.trim() && data.type.trim().toLowerCase() !== "image/jpeg") {
    throw new ApiError(400, "Допускаются только фотографии в формате JPEG.");
  }

  let signature: Uint8Array;
  try {
    signature = new Uint8Array(await data.slice(0, 3).arrayBuffer());
  } catch (error) {
    console.error("Community avatar signature read failed:", error);
    throw new ApiError(500, "Не удалось проверить загруженное изображение.");
  }
  if (signature.length !== 3 || !JPEG_SIGNATURE.every((byte, index) => signature[index] === byte)) {
    throw new ApiError(400, "Допускаются только фотографии в формате JPEG.");
  }
}
