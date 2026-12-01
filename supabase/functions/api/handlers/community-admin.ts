// deno-lint-ignore-file no-explicit-any

import type { CommunityAdminContext } from "./community-admin-context.ts";
import { handleCommunityAdminProfileAction } from "./community-admin-profile.ts";
import { handleCommunityAdminStatusAction } from "./community-admin-status.ts";
import { handleCommunityAdminListAction } from "./community-admin-list.ts";

/** Маршрутизирует административные операции над сообществами. */
export async function handleCommunityAdminAction(
  action: string,
  context: CommunityAdminContext,
): Promise<{ handled: boolean; data?: any }> {
  const profileResult = await handleCommunityAdminProfileAction(action, context);
  if (profileResult.handled) return profileResult;

  const statusResult = await handleCommunityAdminStatusAction(action, context);
  if (statusResult.handled) return statusResult;

  const listResult = await handleCommunityAdminListAction(action, context);
  if (listResult.handled) return listResult;

  return { handled: false };
}
