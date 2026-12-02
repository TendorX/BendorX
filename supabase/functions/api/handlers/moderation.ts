// deno-lint-ignore-file no-explicit-any

import type { ModerationContext } from "./moderation-context.ts";
import { handleModerationQueueAction } from "./moderation-queue.ts";
import { handleCommunityReportsAction } from "./community-reports.ts";
import { handleModerationSubmissionsAction } from "./moderation-submissions.ts";

/** Маршрутизирует действия очереди, жалоб и решений модерации. */
export async function handleModerationAction(
  action: string,
  context: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  const queueResult = await handleModerationQueueAction(action, context);
  if (queueResult.handled) return queueResult;

  const reportResult = await handleCommunityReportsAction(action, context);
  if (reportResult.handled) return reportResult;

  const submissionResult = await handleModerationSubmissionsAction(action, context);
  if (submissionResult.handled) return submissionResult;

  return { handled: false };
}
