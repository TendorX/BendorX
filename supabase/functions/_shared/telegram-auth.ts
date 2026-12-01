import { ApiError } from "./http.ts";

const encoder = new TextEncoder();

async function hmac(keyBytes: Uint8Array, data: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(keyBytes).buffer,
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

// Автоматически подключаем /start webhook при первом запросе главного администратора.
let webhookReadyUntil = 0;

export async function ensureWelcomeWebhook(botToken: string) {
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
export async function verifyTelegram(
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
