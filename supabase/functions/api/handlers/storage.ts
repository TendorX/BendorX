// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";

type StorageContext = {
  db: any;
  tid: number;
  rpc: (...args: any[]) => Promise<any>;
};

/** Подготовка безопасной загрузки изображений в Supabase Storage. */
export async function handleStorageAction(
  action: string,
  { db, tid, rpc }: StorageContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
      case "upload_url": {
        const { data: actor, error: actorError } = await db.from("profiles")
          .select("banned")
          .eq("tid", tid)
          .maybeSingle();
        if (actorError) {
          console.error("Upload permission lookup failed:", actorError.code);
          throw new ApiError(500, "Не удалось проверить доступ к загрузке изображения.");
        }
        if (!actor || actor.banned) throw new ApiError(403, "Аккаунт ограничен.");

        await rpc("tx_rate_limit_consume", { p_action: "upload", p_actor: tid, p_limit: 10, p_window_seconds: 3600 });
        const path = `a/${tid}/${crypto.randomUUID()}.jpg`;
        const signed: any = await db.storage.from("community-media").createSignedUploadUrl(path);
        if (signed.error || !signed.data) {
          console.error("signed upload error:", signed.error?.message);
          throw new ApiError(500, "Не удалось подготовить загрузку изображения. Проверьте, что выполнена миграция 004.");
        }
        data = { path, token: signed.data.token };
        break;
      }
    default:
      return { handled: false };
  }

  return { handled: true, data };
}
