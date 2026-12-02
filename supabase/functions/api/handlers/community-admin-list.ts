// deno-lint-ignore-file no-explicit-any

import type { CommunityAdminContext } from "./community-admin-context.ts";

/** Загрузка и сортировка административного списка сообществ. */
export async function handleCommunityAdminListAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, sendAdminReport, getAdminActorLabel }: CommunityAdminContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
      case "admin_list": {
        const [activeCommunities, deletedCommunities] = await Promise.all([
          rpc("tx_admin_communities", { p_actor: tid, p_deleted: false }),
          rpc("tx_admin_communities", { p_actor: tid, p_deleted: true }),
        ]) as [Array<Record<string, any>>, Array<Record<string, any>>];
        data = [...(activeCommunities ?? []), ...(deletedCommunities ?? [])].sort((a, b) => {
          const priority = (item: Record<string, any>) =>
            item.status === "frozen" || item.status === "deleted" || Boolean(item.deleted_at) ? 0 : 1;
          const priorityDiff = priority(a) - priority(b);
          if (priorityDiff) return priorityDiff;
          const time = (item: Record<string, any>) =>
            Date.parse(item.admin_action_at || item.deleted_at || item.created_at || "") || 0;
          return time(b) - time(a) || Number(b.id) - Number(a.id);
        });
        break;
      }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
