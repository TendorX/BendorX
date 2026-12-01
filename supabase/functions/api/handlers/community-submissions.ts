// deno-lint-ignore-file no-explicit-any

import type { CommunitySubmissionContext } from "./community-submissions-context.ts";
import { handleCommunitySubmissionEditAction } from "./community-submission-edits.ts";
import { handleCommunitySubmissionCreateAction } from "./community-submission-create.ts";

/** Маршрутизирует создание публикаций и редактирование профилей сообществ. */
export async function handleCommunitySubmissionAction(
  action: string,
  context: CommunitySubmissionContext,
): Promise<{ handled: boolean; data?: any }> {
  const editResult = await handleCommunitySubmissionEditAction(action, context);
  if (editResult.handled) return editResult;

  const createResult = await handleCommunitySubmissionCreateAction(action, context);
  if (createResult.handled) return createResult;

  return { handled: false };
}
