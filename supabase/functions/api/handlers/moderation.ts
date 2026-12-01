// deno-lint-ignore-file no-explicit-any

import { ApiError } from "../../_shared/http.ts";
import { cleanText, positiveInteger } from "../../_shared/validation.ts";

type ModerationContext = {
  db: any;
  tid: number;
  body: any;
  rpc: (...args: any[]) => Promise<any>;
  displayName: string;
  user: any;
  verifiedBotToken: string;
  cacheTelegramProfilePhoto: (userId: number) => Promise<string | null>;
};

/** Очередь заявок, жалобы и решения модераторов. */
export async function handleModerationAction(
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

        const { data: reportRows, error: reportsError } = await db.from("community_reports")
          .select("id,community_id,reporter_tid,category,description,created_at")
          .eq("status", "pending").order("created_at", { ascending: true }).limit(200);
        if (reportsError) {
          console.error("Community reports queue lookup failed", reportsError.code);
          throw new ApiError(500, "Не удалось загрузить жалобы");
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

      case "report_submit": {
        const communityId = positiveInteger(body.community_id);
        const category = cleanText(body.category, 32).toLowerCase();
        const allowedCategories = new Set(["spam", "scam", "impersonation", "dangerous", "harassment", "broken_link", "other"]);
        if (!allowedCategories.has(category)) throw new ApiError(400, "Выбери причину из списка.");
        const description = category === "other" ? cleanText(body.description, 500) : "";
        if (category === "other" && description.length < 3) {
          throw new ApiError(400, "Опиши причину жалобы минимум тремя символами.");
        }

        const { data: community, error: communityError } = await db.from("communities")
          .select("id,title,username,link,status,deleted_at,owner_tid")
          .eq("id", communityId).maybeSingle();
        if (communityError) {
          console.error("Community report target lookup failed", communityError.code);
          throw new ApiError(500, "Не удалось проверить сообщество.");
        }
        if (!community || community.status !== "approved" || community.deleted_at) {
          throw new ApiError(404, "Это сообщество больше недоступно для жалоб.");
        }

        // Обновляем фото отправителя по Telegram ID, подтверждённому подписью initData.
        // Отсутствие фото не блокирует отправку жалобы.
        await cacheTelegramProfilePhoto(tid);

        const { data: report, error: reportError } = await db.from("community_reports")
          .insert({ community_id: communityId, reporter_tid: tid, category, description })
          .select("id,created_at").single();
        if (reportError) {
          if (reportError.code === "23505") throw new ApiError(409, "Ты уже отправил жалобу на это сообщество. Она находится на рассмотрении.");
          console.error("Community report insert failed", reportError.code);
          throw new ApiError(500, "Не удалось сохранить жалобу. Попробуй позже.");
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
        const reporterLabel = [displayName, user.username ? "@" + cleanText(user.username, 32) : ""].filter(Boolean).join(" ");
        const communityLink = community.username ? "https://t.me/" + cleanText(community.username, 32) : cleanText(community.link, 200);
        const message = [
          "🚩 Новая жалоба на сообщество",
          "",
          "Жалоба №: " + report.id,
          "Сообщество: " + cleanText(community.title, 80),
          "Ссылка: " + (communityLink || "не указана"),
          "ID сообщества: " + community.id,
          "Причина: " + categoryLabels[category],
          ...(description ? ["Описание: " + description] : []),
          "",
          "Отправитель: " + (reporterLabel || "Пользователь Telegram"),
          "Telegram ID отправителя: " + tid,
          "Дата: " + new Date(report.created_at).toLocaleString("ru-RU", { timeZone: "UTC" }) + " UTC",
          "",
          "Статус: ожидает рассмотрения. Сообщество не изменено.",
        ].join("\n");
        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          try {
            const telegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true }),
            });
            const telegramResult = await telegramResponse.json().catch(() => null);
            if (!telegramResponse.ok || telegramResult?.ok !== true) {
              console.error("Community report Telegram notification failed", telegramResult?.error_code ?? telegramResponse.status);
            }
          } catch (notificationError) {
            console.error("Community report Telegram notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; community report saved to moderation queue only");
        }
        data = { id: report.id, created_at: report.created_at };
        break;
      }

      case "report_resolve": {
        const reportId = positiveInteger(body.report_id);
        const status = cleanText(body.status, 16).toLowerCase();
        const reviewComment = cleanText(body.comment, 500);
        const action = cleanText(body.community_action || "none", 16).toLowerCase();
        const actionComment = cleanText(body.action_comment, 500);
        if (!["resolved", "dismissed"].includes(status)) throw new ApiError(400, "Некорректный статус жалобы.");
        if (!["none", "freeze", "delete"].includes(action)) throw new ApiError(400, "Некорректное действие с сообществом.");
        if (status === "dismissed" && action !== "none") throw new ApiError(400, "При отклонении жалобы нельзя менять сообщество.");
        if (["freeze", "delete"].includes(action) && actionComment.length < 3) {
          throw new ApiError(400, "Укажи обоснование выбранного действия (минимум 3 символа).");
        }

        const resolved = await rpc("tx_resolve_report", {
          p_actor: tid,
          p_report_id: reportId,
          p_status: status,
          p_comment: reviewComment || null,
          p_action: action,
          p_action_comment: actionComment || null,
        }) as Record<string, any>;

        // Жалоба с действием «Удалить» перемещает сообщество в архив.
        // Фотографию сохраняем для возможного восстановления администратором.

        const categoryLabels: Record<string, string> = {
          spam: "Спам и навязчивая реклама",
          scam: "Мошенничество или обман",
          impersonation: "Фейковое сообщество или выдача себя за другое",
          dangerous: "Запрещённый или опасный контент",
          harassment: "Оскорбления и травля",
          broken_link: "Ссылка не работает или ведёт не туда",
          other: "Другая причина",
        };
        const communityTitle = cleanText(resolved.community_title, 100) || "Сообщество";
        const communityUsername = cleanText(resolved.username, 40).replace(/^@/, "");
        const communityLink = communityUsername ? "https://t.me/" + communityUsername : cleanText(resolved.link, 200);
        const reporterTid = Number(resolved.reporter_tid);
        const moderatorName = cleanText(resolved.actor_name, 80) || "Модератор";
        const moderatorUsername = cleanText(resolved.actor_username, 32).replace(/^@/, "");
        const roleLabel = resolved.actor_role === "master_admin" ? "главный администратор"
          : resolved.actor_role === "admin" ? "администратор" : "модератор";
        const moderatorLabel = [moderatorName, moderatorUsername ? "@" + moderatorUsername : ""].filter(Boolean).join(" ");
        const actionLabels: Record<string, string> = {
          none: "Сообщество оставлено без изменений",
          freeze: "Сообщество временно заморожено и скрыто из каталога",
          delete: "Сообщество перемещено в архив удалённых. Администратор сможет его восстановить",
        };
        const actionLine = status === "resolved" ? actionLabels[action] : "";

        if (Number.isSafeInteger(reporterTid) && reporterTid > 0) {
          const notificationTitle = status === "resolved" ? "Жалоба принята" : "Жалоба отклонена";
          const notificationBody = [
            "Ваша жалоба №" + resolved.id + " на сообщество «" + communityTitle + "» рассмотрена.",
            "Решение: " + (status === "resolved" ? "жалоба принята" : "жалоба отклонена") + ".",
            ...(actionLine ? ["Действие: " + actionLine + "."] : []),
            ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
            ...(reviewComment ? ["Комментарий модератора: " + reviewComment] : []),
          ].join(" ");
          const { error: notificationInsertError } = await db.from("notifications").insert({
            tid: reporterTid, title: notificationTitle, body: notificationBody,
          });
          if (notificationInsertError) console.warn("Community report in-app notification failed", notificationInsertError.code);
        }

        if (Number.isSafeInteger(reporterTid) && reporterTid > 0) {
          const userMessage = [
            "📩 Ваша жалоба рассмотрена", "",
            "Жалоба №: " + resolved.id,
            "Сообщество: " + communityTitle,
            "Решение: " + (status === "resolved" ? "жалоба принята" : "жалоба отклонена"),
            ...(actionLine ? ["Действие: " + actionLine] : []),
            ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
            ...(reviewComment ? ["", "Комментарий модератора: " + reviewComment] : []),
            "", "Спасибо, что помогаете поддерживать порядок в Bender X.",
          ].join("\n");
          try {
            const userResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: reporterTid, text: userMessage, disable_web_page_preview: true }),
            });
            const userResult = await userResponse.json().catch(() => null);
            if (!userResponse.ok || userResult?.ok !== true) {
              console.warn("Community report reporter notification failed", {
                error_code: userResult?.error_code ?? userResponse.status, reporter_tid: reporterTid,
              });
            }
          } catch (notificationError) {
            console.warn("Community report reporter notification failed", notificationError);
          }
        }

        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId) {
          const reporterName = cleanText((await db.from("profiles").select("name").eq("tid", reporterTid).maybeSingle()).data?.name, 80) || "Пользователь Telegram";
          const reporterUsername = "";
          const adminMessage = [
            status === "resolved" ? "✅ Жалоба принята" : "❌ Жалоба отклонена", "",
            "Жалоба №: " + resolved.id,
            "Сообщество: " + communityTitle,
            ...(communityLink ? ["Ссылка: " + communityLink] : []),
            "Категория: " + (categoryLabels[resolved.category] || resolved.category),
            "Отправитель: " + reporterName + (reporterUsername ? " @" + reporterUsername : ""),
            "Telegram ID отправителя: " + reporterTid, "",
            ...(actionLine ? ["Действие: " + actionLine] : []),
            ...(actionComment ? ["Обоснование действия: " + actionComment] : []),
            "Решение принял: " + roleLabel + " " + moderatorLabel,
            ...(reviewComment ? ["Комментарий к жалобе: " + reviewComment] : ["Комментарий к жалобе: не оставлен"]),
            "Дата: " + new Date(resolved.resolved_at).toLocaleString("ru-RU", { timeZone: "Europe/Moscow", hour12: false }) + " МСК",
          ].join("\n");
          try {
            const adminResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: adminChatId, text: adminMessage, disable_web_page_preview: true }),
            });
            const adminResult = await adminResponse.json().catch(() => null);
            if (!adminResponse.ok || adminResult?.ok !== true) {
              console.error("Community report resolution admin notification failed", adminResult?.error_code ?? adminResponse.status);
            }
          } catch (notificationError) {
            console.error("Community report resolution admin notification failed", notificationError);
          }
        } else {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; report resolution admin notification is disabled");
        }

        data = { id: reportId, status, review_comment: reviewComment, action, action_comment: actionComment };
        break;
      }

      case "moderate_edit": {
        const revisionId = positiveInteger(body.revision_id);
        const moderationStatus = cleanText(body.status, 12).toLowerCase();
        const moderationReason = cleanText(body.reason, 300);

        // Сравниваем исходный профиль с заявленной редакцией до применения решения.
        let beforeEdit: any = null;
        let proposedEdit: any = null;
        try {
          const { data: revisionRow, error: revisionError } = await db
            .from("community_edit_revisions")
            .select("community_id,payload")
            .eq("id", revisionId)
            .maybeSingle();
          if (revisionError) console.warn("Edit report revision lookup failed", revisionError.code);
          if (revisionRow) {
            proposedEdit = revisionRow.payload ?? null;
            const { data: originalCommunity, error: originalError } = await db
              .from("communities")
              .select("id,title,description,kind,category_ids,avatar_path")
              .eq("id", revisionRow.community_id)
              .maybeSingle();
            if (originalError) console.warn("Edit report original community lookup failed", originalError.code);
            beforeEdit = originalCommunity;
          }
        } catch (diffLookupError) {
          console.warn("Edit report diff lookup failed", diffLookupError);
        }

        const result = await rpc("tx_review_community_edit", {
          p_actor: tid,
          p_revision_id: revisionId,
          p_status: moderationStatus,
          p_reason: moderationReason,
        }) as any;

        const ownerTid = Number(result?.owner_tid);
        const communityId = Number(result?.community_id);
        let community: any = null;
        let moderatorProfile: any = null;
        try {
          const [communityResult, moderatorResult] = await Promise.all([
            Number.isSafeInteger(communityId) && communityId > 0
              ? db.from("communities").select("id,title,username,link,kind").eq("id", communityId).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            db.from("profiles").select("role").eq("tid", tid).maybeSingle(),
          ]);
          community = communityResult.data;
          moderatorProfile = moderatorResult.data;
          if (communityResult.error) console.warn("Edit moderation community lookup failed", communityResult.error.code);
          if (moderatorResult.error) console.warn("Edit moderation staff lookup failed", moderatorResult.error.code);
        } catch (lookupError) {
          console.warn("Edit moderation notification lookup failed", lookupError);
        }

        if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
          const title = cleanText(result?.title || community?.title || "вашего сообщества", 80);
          const message = moderationStatus === "approved"
            ? [
                "✅ Изменения профиля одобрены!",
                "",
                `Изменения сообщества «${title}» прошли модерацию и опубликованы в каталоге BendorX.`,
              ].join("\n")
            : [
                "❌ Изменения профиля отклонены",
                "",
                `Изменения сообщества «${title}» не прошли модерацию.`,
                "",
                `Причина: ${moderationReason || "не указана"}`,
                "",
                "Исправьте замечания и отправьте изменения повторно."
              ].join("\n");
          try {
            const response = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: ownerTid, text: message, disable_web_page_preview: true }),
            });
            const telegramResult = await response.json().catch(() => null);
            if (!response.ok || telegramResult?.ok !== true) {
              console.warn("Community edit owner notification failed", telegramResult?.error_code ?? response.status);
            }
          } catch (notificationError) {
            console.warn("Community edit owner notification failed", notificationError);
          }
        }

        const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
        if (adminChatId && community) {
          try {
            const role = String(moderatorProfile?.role || "").toLowerCase();
            const roleLabel = ["master_admin", "admin", "administrator"].includes(role) ? "администратор" : "модератор";
            const moderatorLabel = [displayName, user.username ? `@${cleanText(user.username, 32)}` : ""].filter(Boolean).join(" ");
            const changedFields: string[] = [];
            if (beforeEdit && proposedEdit) {
              if (String(beforeEdit.title ?? "") !== String(proposedEdit.title ?? "")) changedFields.push("название");
              if (String(beforeEdit.description ?? "") !== String(proposedEdit.description ?? "")) changedFields.push("описание");
              if (String(beforeEdit.kind ?? "") !== String(proposedEdit.kind ?? "")) changedFields.push("тип сообщества");
              const oldCategories = [...(beforeEdit.category_ids ?? [])].map(Number).sort((a: number, b: number) => a - b);
              const newCategories = [...(proposedEdit.category_ids ?? [])].map(Number).sort((a: number, b: number) => a - b);
              if (JSON.stringify(oldCategories) !== JSON.stringify(newCategories)) changedFields.push("категории");
              if (String(beforeEdit.avatar_path ?? "") !== String(proposedEdit.avatar_path ?? "")) changedFields.push("аватар");
            }
            const changesLine = changedFields.length
              ? `Изменено: ${changedFields.join(", ")}`
              : "Изменённые поля: не удалось определить";
            const message = moderationStatus === "approved"
              ? [
                  "✅ Редакция профиля одобрена",
                  "",
                  `Сообщество: ${cleanText(community.title, 80)}`,
                  changesLine,
                  `Сообщество №: ${community.id}`,
                  `Одобрил: ${roleLabel} ${moderatorLabel}`,
                ].join("\n")
              : [
                  "❌ Редакция профиля отклонена",
                  "",
                  `Сообщество: ${cleanText(community.title, 80)}`,
                  changesLine,
                  `Сообщество №: ${community.id}`,
                  `Отклонил: ${roleLabel} ${moderatorLabel}`,
                  `Причина: ${moderationReason || "не указана"}`,
                ].join("\n");
            const response = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: adminChatId, text: message, disable_web_page_preview: true }),
            });
            const telegramResult = await response.json().catch(() => null);
            if (!response.ok || telegramResult?.ok !== true) {
              console.error("Edit moderation admin Telegram notification failed", telegramResult?.error_code ?? response.status);
            }
          } catch (notificationError) {
            console.error("Edit moderation admin Telegram notification failed", notificationError);
          }
        } else if (!adminChatId) {
          console.warn("BENDORX_ADMIN_CHAT_ID is not configured; edit moderation reports are disabled");
        }

        data = result;
        break;
      }

      case "stats": {
        data = await rpc("tx_stats", {
          p_actor: tid,
        });

        break;
      }

      case "moderate": {
        const applicationId = positiveInteger(body.id);
        const moderationStatus = cleanText(body.status, 12).toLowerCase();
        const moderationReason = cleanText(body.reason, 300);

        await rpc("tx_moderate", {
          p_actor: tid,
          p_id: applicationId,
          p_status: moderationStatus,
          p_reason: moderationReason,
        });

        // После успешного решения модерации уведомляем владельца публикации
        // в личные сообщения. Недоступность Telegram-уведомления не отменяет решение.
        if (["approved", "rejected"].includes(moderationStatus)) {
          try {
            const [{ data: moderatedCommunity, error: communityError },
              { data: moderatorProfile, error: moderatorError }] = await Promise.all([
              db.from("communities")
                .select("id,title,username,kind,owner_tid")
                .eq("id", applicationId)
                .maybeSingle(),
              db.from("profiles")
                .select("role")
                .eq("tid", tid)
                .maybeSingle(),
            ]);

            if (communityError || !moderatedCommunity) {
              console.error("Moderation notification: community lookup failed", communityError?.code ?? "NOT_FOUND");
            } else {
              if (moderatorError) {
                console.warn("Moderation notification: moderator profile unavailable", moderatorError.code);
              }
              const kindLabel = moderatedCommunity.kind === "channel" ? "канал" : "группу / чат";
              const publicationTitle = cleanText(moderatedCommunity.title, 80);
              const publicationLink = cleanText(moderatedCommunity.username, 40);
              const ownerTid = Number(moderatedCommunity.owner_tid);

              if (Number.isSafeInteger(ownerTid) && ownerTid > 0) {
                const userMessage = moderationStatus === "approved"
                  ? [
                      "🎉 Ваша публикация одобрена!",
                      "",
                      `Ваш ${kindLabel} «${publicationTitle}» успешно прошёл модерацию и теперь доступен в каталоге Bender X.`,
                      publicationLink ? `Открыть: https://t.me/${publicationLink.replace(/^@/, "")}` : "",
                      "",
                      "Спасибо, что развиваетесь вместе с нами! 🚀",
                    ].filter(Boolean).join("\n")
                  : [
                      "❌ Ваша публикация отклонена",
                      "",
                      `К сожалению, ${kindLabel} «${publicationTitle}» не прошёл модерацию.`,
                      "",
                      `Причина: ${moderationReason || "не указана"}`,
                      "",
                      "Исправьте замечания и отправьте публикацию повторно.",
                    ].join("\n");

                const userTelegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    chat_id: ownerTid,
                    text: userMessage,
                    disable_web_page_preview: true,
                  }),
                });
                const userTelegramResult = await userTelegramResponse.json().catch(() => null);
                if (!userTelegramResponse.ok || userTelegramResult?.ok !== true) {
                  console.warn("Publication owner Telegram notification failed", {
                    error_code: userTelegramResult?.error_code ?? userTelegramResponse.status,
                    owner_tid: ownerTid,
                  });
                }
              } else {
                console.warn("Publication owner Telegram notification skipped: owner_tid is missing", applicationId);
              }

              // Сохраняем существующее уведомление в закрытый чат администраторов.
              const adminChatId = (Deno.env.get("BENDORX_ADMIN_CHAT_ID") || "").trim();
              if (adminChatId) {
                const role = String(moderatorProfile?.role || "").toLowerCase();
                const roleLabel = ["master_admin", "admin", "administrator"].includes(role)
                  ? "администратор"
                  : "модератор";
                const moderatorLabel = [
                  displayName,
                  user.username ? `@${cleanText(user.username, 32)}` : "",
                ].filter(Boolean).join(" ");
                const adminMessage = moderationStatus === "approved"
                  ? [
                      "✅ Заявка одобрена",
                      "",
                      `Заявка №: ${moderatedCommunity.id}`,
                      `Название: ${publicationTitle}`,
                      `Тип: ${kindLabel}`,
                      `Одобрил: ${roleLabel} ${moderatorLabel}`,
                    ].join("\n")
                  : [
                      "❌ Заявка отклонена",
                      "",
                      `Заявка №: ${moderatedCommunity.id}`,
                      `Название: ${publicationTitle}`,
                      `Тип: ${kindLabel}`,
                      `Отклонил: ${roleLabel} ${moderatorLabel}`,
                      `Причина: ${moderationReason || "не указана"}`,
                    ].join("\n");

                const adminTelegramResponse = await fetch(`https://api.telegram.org/bot${verifiedBotToken}/sendMessage`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    chat_id: adminChatId,
                    text: adminMessage,
                    disable_web_page_preview: true,
                  }),
                });
                const adminTelegramResult = await adminTelegramResponse.json().catch(() => null);
                if (!adminTelegramResponse.ok || adminTelegramResult?.ok !== true) {
                  console.error("Moderation admin Telegram notification failed", {
                    status: adminTelegramResponse.status,
                    errorCode: adminTelegramResult?.error_code ?? null,
                    description: adminTelegramResult?.description ?? null,
                  });
                }
              } else {
                console.error("[ADMIN REPORT NOT SENT] BENDORX_ADMIN_CHAT_ID is missing", { event: "publication_moderated" });
              }
            }
          } catch (notificationError) {
            console.error("Moderation Telegram notification failed", notificationError);
          }
        }

        data = true;
        break;
      }

    default:
      return { handled: false };
  }

  return { handled: true, data };
}
