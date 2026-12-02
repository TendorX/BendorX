export const APP_URL = "https://tendorx.github.io/BendorX/";
const BOT_TOKEN_NAMES = ["BENDORX_BOT_TOKEN", "TELEGRAM_BOT_TOKEN", "TENDORX_BOT_TOKEN", "BOT_TOKEN"];
function hex(bytes: Uint8Array) {
  return Array.from(bytes).map((value) => value.toString(16).padStart(2, "0")).join("");
}
export async function webhookSecret(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${token}:bendorx-welcome-webhook-v1`));
  return hex(new Uint8Array(digest));
}
function safeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

// Authenticate webhook requests locally; invalid requests must not trigger Telegram API calls.
export async function getBotTokenForWebhook(receivedSecret: string) {
  if (!/^[a-f0-9]{64}$/i.test(receivedSecret)) return null;
  const candidates = [...new Set(BOT_TOKEN_NAMES.map((name) => (Deno.env.get(name) || "").trim()).filter(Boolean))];
  for (const token of candidates) {
    if (safeEqual(await webhookSecret(token), receivedSecret.toLowerCase())) return token;
  }
  return null;
}
export async function getBotToken() {
  const candidates = [...new Set(BOT_TOKEN_NAMES.map((name) => (Deno.env.get(name) || "").trim()).filter(Boolean))];
  for (const token of candidates) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getMe`);
      const result = await response.json();
      if (response.ok && result?.ok === true && result.result?.username?.toLowerCase() === "bendorx_bot") return token;
    } catch { /* Try another configured token. */ }
  }
  throw new Error("BendorX bot token is not configured");
}
export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char] || char));
}
export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
export async function telegram(token: string, method: string, payload: unknown) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) throw new Error(`Telegram ${method} failed: ${result?.error_code ?? response.status}`);
  return result.result;
}
