// deno-lint-ignore-file no-explicit-any

import type { ModerationContext } from "./moderation-context.ts";
import { handleModerationEditAction } from "./moderation-edit.ts";
import { handleModerationApplicationAction } from "./moderation-application.ts";

/** Маршрутизирует решения по редакциям профилей и новым публикациям. */
export async function handleModerationSubmissionsAction(
  action: string,
  context: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  const editResult = await handleModerationEditAction(action, context);
  if (editResult.handled) return editResult;

  const applicationResult = await handleModerationApplicationAction(action, context);
  if (applicationResult.handled) return applicationResult;

  return { handled: false };
}
