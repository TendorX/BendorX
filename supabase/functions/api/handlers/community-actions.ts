// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { positiveInteger } from "../../_shared/validation.ts";

type CommunityActionContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
};

/** Профиль, голоса, избранное, статистика и учёт переходов. */
export async function handleCommunityAction(
  action: string,
  { db, tid, body, rpc }: CommunityActionContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      // Профиль пользователя, голосования, избранное и переходы.
      case "community_website": {
        const communityId = positiveInteger(body.id);
        const { data: community, error } = await db.from("communities")
          .select("website_url").eq("id", communityId).eq("status", "approved").is("deleted_at", null).maybeSingle();
        if (error) throw new ApiError(500, "Не удалось загрузить ссылку на сайт.");
        data = { website_url: community?.website_url || "" };
        break;
      }

      case "me": {
        data = await rpc("tx_me", {
          p_tid: tid,
        });

        break;
      }

      case "vote": {
        data = await rpc("tx_vote", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });

        break;
      }

      case "fav": {
        // Favorites must follow the same ban policy as voting and other user mutations.
        // Fail closed if the profile lookup fails or the profile is unexpectedly missing.
        const { data: actor, error: actorError } = await db
          .from("profiles")
          .select("banned")
          .eq("tid", tid)
          .maybeSingle();
        if (actorError) {
          console.error("Favorite actor status lookup failed:", actorError.code);
          throw new ApiError(500, "Не удалось проверить ограничения аккаунта.");
        }
        if (!actor || actor.banned) {
          throw new ApiError(403, "Аккаунт ограничен");
        }

        data = await rpc("tx_fav", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });

        break;
      }

      case "community_stats": {
        data = await rpc("tx_community_stats", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });
        break;
      }

      case "community_owner_status": {
        const communityId = positiveInteger(body.id);
        const { data: community, error: communityError } = await db.from("communities")
          .select("id,owner_verified,status,deleted_at")
          .eq("id", communityId)
          .maybeSingle();
        if (communityError) {
          console.error("Community owner status lookup failed", communityError.code);
          throw new ApiError(500, "Не удалось проверить статус владельца сообщества.");
        }
        if (!community || community.status !== "approved" || community.deleted_at) {
          throw new ApiError(404, "Сообщество больше недоступно.");
        }
        data = { id: community.id, owner_verified: Boolean(community.owner_verified) };
        break;
      }

      case "click": {
        const communityId = positiveInteger(body.id);

        // Не больше 60 кликов от одного пользователя за час.
        // Лимит хранится в Supabase и не сбрасывается при перезапуске API.
        await rpc("tx_rate_limit_consume", {
          p_action: "click",
          p_actor: tid,
          p_limit: 60,
          p_window_seconds: 3600,
        });

        await rpc("tx_track_click", {
          p_tid: tid,
          p_id: communityId,
        });

        data = true;
        break;
      }

      case "unvote": {
        await rpc("tx_rate_limit_consume", {
          p_action: "unvote",
          p_actor: tid,
          p_limit: 20,
          p_window_seconds: 3600,
        });
        data = await rpc("tx_unvote", {
          p_tid: tid,
          p_id: positiveInteger(body.id),
        });
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
