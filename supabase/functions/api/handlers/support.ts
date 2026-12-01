// deno-lint-ignore-file no-explicit-any

import type { SupportContext } from "./support-context.ts";
import { handleSupportUserAction } from "./support-user.ts";
import { handleSupportAdminAction } from "./support-admin.ts";

/** Маршрутизирует пользовательские и административные действия техподдержки. */
export async function handleSupportAction(
  action: string,
  context: SupportContext,
): Promise<{ handled: boolean; data?: any }> {
  const userResult = await handleSupportUserAction(action, context);
  if (userResult.handled) return userResult;

  const adminResult = await handleSupportAdminAction(action, context);
  if (adminResult.handled) return adminResult;

  return { handled: false };
}
