import { ApiError } from "../../_shared/http.ts";

type CategorySubscriptionContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (name: string, params: Record<string, unknown>) => Promise<any>;
};

/** Чтение и сохранение персональных подписок на категории. */
export async function handleCategorySubscriptionAction(
  action: string,
  { db, tid, body, rpc }: CategorySubscriptionContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;

  switch (action) {
    case "category_subscriptions_get": {
      const { data: rows, error } = await db
        .from("category_subscriptions")
        .select("category_id,content_type")
        .eq("tid", tid);
      if (error) {
        console.error("Category subscriptions lookup failed", error.code);
        throw new ApiError(500, "Не удалось загрузить подписки на категории.");
      }
      const activeCategories = await rpc("tx_categories", {});
      const categorySlugById = new Map<number, string>(
        (activeCategories || []).map((category: any): [number, string] => [
          Number(category.id),
          String(category.slug || ""),
        ]),
      );
      data = {
        communities: (rows || [])
          .filter((row: any) => {
            if (row.content_type !== "communities") return false;
            const slug = categorySlugById.get(Number(row.category_id)) || "";
            return Boolean(slug) && !slug.startsWith("bot-");
          })
          .map((row: any) => Number(row.category_id)),
        bots: (rows || [])
          .filter((row: any) => {
            if (row.content_type !== "bots") return false;
            return (categorySlugById.get(Number(row.category_id)) || "").startsWith("bot-");
          })
          .map((row: any) => Number(row.category_id)),
      };
      break;
    }

    case "category_subscriptions_save": {
      const normalizeIds = (value: unknown) => Array.isArray(value)
        ? [...new Set(value.map((item) => Number(item)).filter((item) => Number.isSafeInteger(item) && item > 0))]
        : [];
      const communityCategoryIds = normalizeIds(body.community_category_ids);
      const botCategoryIds = normalizeIds(body.bot_category_ids);
      if (communityCategoryIds.length > 50 || botCategoryIds.length > 50) {
        throw new ApiError(400, "Можно выбрать не более 50 категорий в каждом разделе.");
      }
      data = await rpc("tx_save_category_subscriptions", {
        p_tid: tid,
        p_community_category_ids: communityCategoryIds,
        p_bot_category_ids: botCategoryIds,
      });
      break;
    }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
