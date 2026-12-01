import { ApiError } from "./errors.ts";

export function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "")
    .replace(
      /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function cleanWebsiteUrl(value: unknown) {
  const raw = cleanText(value, 500);
  if (!raw) return null;
  let parsed: URL;
  try { parsed = new URL(raw); } catch { throw new ApiError(400, "Укажите полную ссылку на сайт, начиная с https://"); }
  if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
    throw new ApiError(400, "Ссылка на сайт должна быть безопасной HTTPS-ссылкой.");
  }
  return parsed.toString();
}

export function positiveInteger(value: unknown) {
  const number = Number(value);

  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new ApiError(400, "Неверные параметры запроса");
  }

  return number;
}
