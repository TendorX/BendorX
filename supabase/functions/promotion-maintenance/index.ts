import { getBotToken, jsonResponse } from "../_shared/telegram-bot.ts";
import { drainPromotionOutbox, processPromotionRefunds } from "../bot-webhook/payments.ts";

function hex(bytes: Uint8Array) {
  return Array.from(bytes).map((value) => value.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function verifyMaintenanceRequest(request: Request, body: string) {
  const secret = (Deno.env.get("BENDORX_MAINTENANCE_SECRET") || "").trim();
  const timestamp = request.headers.get("x-bendorx-timestamp") || "";
  const signature = (request.headers.get("x-bendorx-signature") || "").toLowerCase();
  if (!secret || !/^\\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)) return false;

  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Date.now() - seconds * 1000) > 5 * 60 * 1000) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${body}`),
  );
  return constantTimeEqual(hex(new Uint8Array(digest)), signature);
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    const body = await request.text();
    if (!await verifyMaintenanceRequest(request, body)) {
      return new Response("Unauthorized", { status: 401 });
    }
    try {
      JSON.parse(body);
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const token = await getBotToken();
    await processPromotionRefunds(token);
    await drainPromotionOutbox(token);
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("Promotion maintenance failed:", error instanceof Error ? error.message : "unknown");
    return jsonResponse({ error: "Internal error" }, 500);
  }
});
