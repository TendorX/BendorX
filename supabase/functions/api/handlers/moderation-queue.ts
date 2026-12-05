// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import type { ModerationContext } from "./moderation-context.ts";

/** Очередь заявок и статистика модерации. */
export async function handleModerationQueueAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, cacheTelegramProfilePhoto }: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
    case "queue": {
      const q = ((await rpc("tx_queue", { p_actor: tid })) ?? []) as Array<{ id: number; kind?: string | null; owner_tid?: number }>;
      const edits = ((await rpc("tx_edit_queue", { p_actor: tid })) ?? []) as Array<Record<string, unknown>>;
      const m: any = q.length ? await db.from("communities").select("id,avatar_path,kind").in("id", q.map((x) => x.id)) : { data: [] };
      const mp = new Map<number, { avatar_path: string | null; kind: string | null }>((m.data ?? []).map((x: any) => [Number(x.id), { avatar_path: x.avatar_path ?? null, kind: x.kind ?? null }] as const));
      const originalQueue = q.map((x) => {
        const extra = mp.get(x.id);
        return { ...x, type: "submission", avatar_path: extra?.avatar_path ?? null, kind: extra?.kind ?? x.kind ?? null };
      });

      const ownerIds = [...new Set([...originalQueue, ...edits]
        .map((item: any) => Number(item.owner_tid)).filter((id: number) => Number.isSafeInteger(id) && id > 0))];
      const { data: ownerProfiles, error: ownerProfilesError } = ownerIds.length
        ? await db.from("profiles").select("tid,photo_url").in("tid", ownerIds)
        : { data: [], error: null };
      if (ownerProfilesError) {
        console.error("Moderation owner photos lookup failed", ownerProfilesError.code);
        throw new ApiError(500, "Не удалось загрузить фотографии отправителей заявок");
      }
      const ownerPhotoMap = new Map((ownerProfiles ?? []).map((profile: any) => [Number(profile.tid), profile.photo_url ?? null]));
      const queueWithOwnerPhotos = originalQueue.map((item: any) => ({
        ...item, owner_photo_url: ownerPhotoMap.get(Number(item.owner_tid)) ?? null,
      }));
      const editsWithOwnerPhotos = edits.map((item: any) => ({
        ...item, owner_photo_url: ownerPhotoMap.get(Number(item.owner_tid)) ?? null,
      }));

      const reportRows: any[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data: page, error: reportsError } = await db.from("community_reports")
          .select("id,community_id,reporter_tid,category,description,created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + 999);
        if (reportsError) {
          console.error("Community reports queue lookup failed", reportsError.code);
          throw new ApiError(500, "Не удалось загрузить жалобы");
        }
        reportRows.push(...(page ?? []));
        if (!page || page.length < 1000) break;
      }
      const communityIds = [...new Set((reportRows ?? []).map((row: any) => Number(row.community_id)))];
      const reporterIds = [...new Set((reportRows ?? []).map((row: any) => Number(row.reporter_tid)))];
      const [{ data: reportCommunities, error: reportCommunitiesError }, { data: initialReporters, error: reportersError }] = await Promise.all([
        communityIds.length ? db.from("communities").select("id,title,username,link,description,kind,avatar_path").in("id", communityIds) : Promise.resolve({ data: [], error: null }),
        reporterIds.length ? db.from("profiles").select("tid,name,username,photo_url").in("tid", reporterIds) : Promise.resolve({ data: [], error: null }),
      ]);
      // Постепенно подгружаем фото и для старых жалоб, если их ещё нет в профиле.
      const reportersWithoutPhotos = (initialReporters ?? []).filter((profile: any) => !profile.photo_url).slice(0, 10);
      if (reportersWithoutPhotos.length) {
        await Promise.all(reportersWithoutPhotos.map((profile: any) =>
          cacheTelegramProfilePhoto(Number(profile.tid))
        ));
      }
      const { data: reporters, error: refreshedReportersError } = reporterIds.length
        ? await db.from("profiles").select("tid,name,username,photo_url").in("tid", reporterIds)
        : { data: [], error: null };
      if (refreshedReportersError) {
        console.error("Community reports reporter photos refresh failed", refreshedReportersError.code);
      }
      if (reportCommunitiesError || reportersError) {
        console.error("Community reports details lookup failed", reportCommunitiesError?.code ?? reportersError?.code);
        throw new ApiError(500, "Не удалось загрузить подробности жалоб");
      }
      const communityMap = new Map((reportCommunities ?? []).map((row: any) => [Number(row.id), row]));
      const reporterMap = new Map((reporters ?? []).map((row: any) => [Number(row.tid), row]));
      const categoryLabels: Record<string, string> = {
        spam: "Спам и навязчивая реклама",
        scam: "Мошенничество или обман",
        impersonation: "Фейковое сообщество или выдача себя за другое",
        dangerous: "Запрещённый или опасный контент",
        harassment: "Оскорбления и травля",
        broken_link: "Ссылка не работает или ведёт не туда",
        other: "Другая причина",
      };
      const reports = (reportRows ?? []).flatMap((row: any) => {
        const community: any = communityMap.get(Number(row.community_id));
        const reporter: any = reporterMap.get(Number(row.reporter_tid));
        if (!community) return [];
        return [{
          type: "report", id: row.id, report_id: row.id, community_id: row.community_id,
          title: community.title, username: community.username, link: community.link,
          description: community.description, kind: community.kind, avatar_path: community.avatar_path,
          category: row.category, category_label: categoryLabels[row.category] ?? row.category,
          report_description: row.description, at: row.created_at,
          reporter: reporter?.name ?? "Пользователь Telegram",
          reporter_username: reporter?.username ?? null, reporter_photo_url: reporter?.photo_url ?? null, reporter_tid: row.reporter_tid,
        }];
      });
      data = [...reports, ...queueWithOwnerPhotos, ...editsWithOwnerPhotos];
      break;
    }

    case "stats": {
      data = await rpc("tx_stats", {
        p_actor: tid,
      });

      break;
    }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
