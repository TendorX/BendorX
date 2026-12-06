// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import type { ModerationContext } from "./moderation-context.ts";

const PAGE_SIZE = 50;
const QUEUE_STREAMS = ["reports", "submissions", "edits"] as const;

type QueueStream = typeof QUEUE_STREAMS[number];
type QueueCursor = { created_at: string; id: string } | { done: true } | null;

/** Проверяет курсор до передачи в SQL: значения приходят от клиента и не считаются доверенными. */
function readQueueCursor(body: Record<string, unknown>, stream: QueueStream): QueueCursor {
  const cursors = body.cursors;
  if (cursors === undefined || cursors === null) return null;
  if (typeof cursors !== "object" || Array.isArray(cursors)) {
    throw new ApiError(400, "Некорректные параметры очереди");
  }

  const cursor = (cursors as Record<string, unknown>)[stream];
  if (cursor === undefined || cursor === null) return null;
  if (typeof cursor !== "object" || Array.isArray(cursor)) {
    throw new ApiError(400, "Некорректный курсор очереди");
  }

  const value = cursor as Record<string, unknown>;
  if (value.done === true && Object.keys(value).length === 1) return { done: true };
  const id = String(value.id ?? "");
  const createdAt = value.created_at;
  if (
    typeof createdAt !== "string"
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(createdAt)
    || !Number.isFinite(Date.parse(createdAt))
    || !/^[1-9]\d{0,18}$/.test(id)
    || BigInt(id) > 9223372036854775807n
  ) {
    throw new ApiError(400, "Некорректный курсор очереди");
  }
  return { created_at: createdAt, id };
}

function cursorArgs(cursor: QueueCursor) {
  if (!cursor || "done" in cursor) {
    return { p_cursor_created_at: null, p_cursor_id: null };
  }
  return { p_cursor_created_at: cursor.created_at, p_cursor_id: cursor.id };
}

/** Очередь заявок, изменений профиля и жалоб с независимыми keyset-курсорами. */
export async function handleModerationQueueAction(
  action: string,
  { db, tid, body, rpc, displayName, user, verifiedBotToken, cacheTelegramProfilePhoto }: ModerationContext,
): Promise<{ handled: boolean; data?: any }> {
  let data: any;
  switch (action) {
    case "queue": {
      const cursors = Object.fromEntries(
        QUEUE_STREAMS.map((stream) => [stream, readQueueCursor(body, stream)]),
      ) as Record<QueueStream, QueueCursor>;

      const fetchPage = async (stream: QueueStream, functionName: string) => {
        const cursor = cursors[stream];
        if (cursor && "done" in cursor) {
          return { items: [], has_more: false, next_cursor: null };
        }
        return await rpc(functionName, {
          p_actor: tid,
          ...cursorArgs(cursor),
          p_limit: PAGE_SIZE,
        }) ?? { items: [], has_more: false, next_cursor: null };
      };

      const [reportPage, submissionPage, editPage] = await Promise.all([
        fetchPage("reports", "tx_report_queue_page"),
        fetchPage("submissions", "tx_queue_page"),
        fetchPage("edits", "tx_edit_queue_page"),
      ]);

      const reportRows = Array.isArray(reportPage.items) ? reportPage.items : [];
      const submissions = Array.isArray(submissionPage.items) ? submissionPage.items : [];
      const edits = Array.isArray(editPage.items) ? editPage.items : [];

      const ownerIds = [...new Set([...submissions, ...edits]
        .map((item: any) => Number(item.owner_tid))
        .filter((id: number) => Number.isSafeInteger(id) && id > 0))];
      const { data: ownerProfiles, error: ownerProfilesError } = ownerIds.length
        ? await db.from("profiles").select("tid,photo_url").in("tid", ownerIds)
        : { data: [], error: null };
      if (ownerProfilesError) {
        console.error("Moderation owner photos lookup failed", ownerProfilesError.code);
        throw new ApiError(500, "Не удалось загрузить фотографии отправителей заявок");
      }
      const ownerPhotoMap = new Map((ownerProfiles ?? []).map((profile: any) => [
        Number(profile.tid), profile.photo_url ?? null,
      ]));
      const queueWithOwnerPhotos = submissions.map((item: any) => ({
        ...item, type: "submission",
        owner_photo_url: ownerPhotoMap.get(Number(item.owner_tid)) ?? null,
      }));
      const editsWithOwnerPhotos = edits.map((item: any) => ({
        ...item,
        owner_photo_url: ownerPhotoMap.get(Number(item.owner_tid)) ?? null,
      }));

      const reporterIds = [...new Set(reportRows.map((row: any) => Number(row.reporter_tid))
        .filter((id: number) => Number.isSafeInteger(id) && id > 0))];
      const reportersWithoutPhotos = reportRows
        .filter((row: any) => !row.reporter_photo_url && Number.isSafeInteger(Number(row.reporter_tid)))
        .slice(0, 10);
      if (reportersWithoutPhotos.length) {
        await Promise.all(reportersWithoutPhotos.map((row: any) =>
          cacheTelegramProfilePhoto(Number(row.reporter_tid))
        ));
      }
      if (reportersWithoutPhotos.length && reporterIds.length) {
        const { data: refreshedReporters, error: refreshedReportersError } = await db
          .from("profiles").select("tid,name,username,photo_url").in("tid", reporterIds);
        if (refreshedReportersError) {
          console.error("Community reports reporter photos refresh failed", refreshedReportersError.code);
        } else {
          const reporterMap = new Map<number, any>((refreshedReporters ?? []).map((row: any) => [Number(row.tid), row] as const));
          for (const report of reportRows) {
            const reporter = reporterMap.get(Number(report.reporter_tid));
            if (reporter) {
              report.reporter = reporter.name ?? report.reporter;
              report.reporter_username = reporter.username ?? null;
              report.reporter_photo_url = reporter.photo_url ?? null;
            }
          }
        }
      }

      const categoryLabels: Record<string, string> = {
        spam: "Спам и навязчивая реклама",
        scam: "Мошенничество или обман",
        impersonation: "Фейковое сообщество или выдача себя за другое",
        dangerous: "Запрещённый или опасный контент",
        harassment: "Оскорбления и травля",
        broken_link: "Ссылка не работает или ведёт не туда",
        other: "Другая причина",
      };
      const reports = reportRows.map((row: any) => ({
        ...row,
        category_label: categoryLabels[row.category] ?? row.category,
      }));

      const pageState = (page: any) => ({
        has_more: page.has_more === true,
        cursor: page.has_more === true && page.next_cursor
          ? page.next_cursor
          : { done: true },
      });
      const reportState = pageState(reportPage);
      const submissionState = pageState(submissionPage);
      const editState = pageState(editPage);

      data = {
        items: [...reports, ...queueWithOwnerPhotos, ...editsWithOwnerPhotos],
        cursors: {
          reports: reportState.cursor,
          submissions: submissionState.cursor,
          edits: editState.cursor,
        },
        has_more: {
          reports: reportState.has_more,
          submissions: submissionState.has_more,
          edits: editState.has_more,
        },
      };
      break;
    }

    case "stats": {
      data = await rpc("tx_stats", { p_actor: tid });
      break;
    }
    default:
      return { handled: false };
  }
  return { handled: true, data };
}
