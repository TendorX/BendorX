import { useEffect, useRef } from 'react';

/** Обработка заявок, жалоб и административных действий над сообществами. */
export default function useModerationActions({
  api, notify, reloadEverything, setRejecting, setRejectReason, setSelectedQueueItem, reportOpen,
  details, setDetails, setReportCategory, setReportReason, setReportMode, setReportOpen,
  setSupportSelectedTicketId, setSupportCategory, setSupportSubject, setSupportMessage,
  setSupportCreateOpen, setTab, reportSubmitting, setReportSubmitting, reportCategory,
  reportReason, reportReviewComment, setReportReviewComment, setReportActionItem,
  setReportActionReason, communityAction, communityActionReason, setCommunityAction,
  setCommunityActionReason, setCommunityActionSaving, setAdminDetails = () => {},
}) {
  const actionRequestsInFlightRef = useRef(new Set());
  const reportSubmissionInFlightRef = useRef(false);
  const communityActionInFlightRef = useRef(false);
  const reportOwnerCheckRequestRef = useRef(0);
  const detailsRef = useRef(details);
  detailsRef.current = details;

  // Closing the report modal cancels any pending owner-status check.
  useEffect(() => {
    if (!reportOpen) reportOwnerCheckRequestRef.current += 1;
  }, [reportOpen]);

  const moderate = async (item, status, reason = '') => {
    const requestKey = `moderate:${item.id}:${status}`;
    if (actionRequestsInFlightRef.current.has(requestKey)) return;
    actionRequestsInFlightRef.current.add(requestKey);
    try {
      await api('moderate', { id: item.id, status, reason });
      setRejecting(null); setRejectReason(''); setSelectedQueueItem(null);
      await reloadEverything();
      notify(status === 'approved' ? 'Сообщество опубликовано' : 'Статус обновлён');
    } catch (err) { notify(err.message); }
    finally { actionRequestsInFlightRef.current.delete(requestKey); }
  };

  const openCommunityReport = async () => {
    if (!details?.id) return;
    const communityId = Number(details.id);
    const requestId = ++reportOwnerCheckRequestRef.current;
    try {
      const ownerStatus = await api('community_owner_status', { id: communityId });
      if (requestId !== reportOwnerCheckRequestRef.current
        || Number(detailsRef.current?.id) !== communityId) return;
      const currentDetails = { ...detailsRef.current, owner_verified: Boolean(ownerStatus?.owner_verified) };
      setDetails(currentDetails);
      setReportCategory('spam');
      setReportReason('');
      setReportMode(currentDetails.owner_verified ? 'report' : 'choose');
      setReportOpen(true);
    } catch (err) {
      if (requestId === reportOwnerCheckRequestRef.current
        && Number(detailsRef.current?.id) === communityId) {
        notify(err.message || 'Не удалось проверить статус владельца сообщества.');
      }
    }
  };

  const startOwnerCommunityRequest = () => {
    if (!details) return;
    const communityTitle = String(details.title || 'Сообщество').trim();
    const communityUsername = String(details.username || '').replace(/^@/, '').trim();
    const communityLink = communityUsername ? `https://t.me/${communityUsername}` : 'Ссылка доступна в карточке сообщества Bendor-X';
    setReportOpen(false);
    setDetails(null);
    setSupportSelectedTicketId(null);
    setSupportCategory('community');
    setSupportSubject('Моё сообщество опубликовано без моего разрешения');
    setSupportMessage(
      `Здравствуйте! Я владелец сообщества «${communityTitle}». Оно было опубликовано в каталоге Bendor-X без моего разрешения. Прошу связаться со мной, чтобы подтвердить мои права на сообщество и разобраться в ситуации.\\nСсылка на сообщество: ${communityLink}\\nКонтактный Telegram-аккаунт для связи указан в описании сообщества.`
    );
    setSupportCreateOpen(true);
    setTab('support');
  };

  const submitCommunityReport = async (event) => {
    event?.preventDefault?.();
    if (!details?.id || reportSubmitting || reportSubmissionInFlightRef.current) return;
    if (reportCategory === 'other' && reportReason.trim().length < 3) {
      return notify('Опиши причину жалобы минимум тремя символами.');
    }
    reportSubmissionInFlightRef.current = true;
    setReportSubmitting(true);
    try {
      await api('report_submit', {
        community_id: Number(details.id),
        category: reportCategory,
        description: reportCategory === 'other' ? reportReason.trim() : '',
      });
      setReportOpen(false);
      setReportReason('');
      notify('Жалоба отправлена на рассмотрение модерации.');
    } catch (err) {
      notify(err.message || 'Не удалось отправить жалобу.');
    } finally {
      reportSubmissionInFlightRef.current = false;
      setReportSubmitting(false);
    }
  };

  const resolveCommunityReport = async (item, status, action = 'none', actionComment = '') => {
    const requestKey = `report:${item.report_id || item.id}:${status}:${action}`;
    if (actionRequestsInFlightRef.current.has(requestKey)) return;
    actionRequestsInFlightRef.current.add(requestKey);
    try {
      await api('report_resolve', {
        report_id: item.report_id || item.id,
        status,
        comment: reportReviewComment.trim(),
        community_action: action,
        action_comment: actionComment.trim(),
      });
      setSelectedQueueItem(null);
      setReportActionItem(null);
      setReportReviewComment('');
      setReportActionReason('');
      await reloadEverything();
      const actionText = action === 'freeze' ? 'Сообщество заморожено.' : action === 'delete' ? 'Сообщество перемещено в архив.' : '';
      notify(status === 'resolved' ? (actionText || 'Жалоба принята. Сообщество не изменено.') : 'Жалоба отклонена.');
    } catch (err) {
      notify(err.message || 'Не удалось обновить жалобу.');
    } finally {
      actionRequestsInFlightRef.current.delete(requestKey);
    }
  };

  const moderateEdit = async (item, status, reason = '') => {
    const requestKey = `edit:${item.revision_id || item.id}:${status}`;
    if (actionRequestsInFlightRef.current.has(requestKey)) return;
    actionRequestsInFlightRef.current.add(requestKey);
    try {
      await api('moderate_edit', { revision_id: item.revision_id || item.id, status, reason });
      setRejecting(null); setRejectReason(''); setSelectedQueueItem(null);
      await reloadEverything();
      notify(status === 'approved' ? 'Новая версия профиля опубликована' : 'Изменения отклонены. Старый профиль сохранён.');
    } catch (err) { notify(err.message); }
    finally { actionRequestsInFlightRef.current.delete(requestKey); }
  };

  const openCommunityAction = (item, type) => {
    setCommunityAction({ item, type });
    setCommunityActionReason('');
  };
  const adminDelete = (item) => openCommunityAction(item, 'delete');
  const adminFreeze = (item) => openCommunityAction(item, 'freeze');
  const adminRestore = (item) => openCommunityAction(item, 'restore');
  const adminPurge = (item) => openCommunityAction(item, 'purge');

  const submitCommunityAction = async () => {
    if (!communityAction || communityActionReason.trim().length < 3 || communityActionInFlightRef.current) return;
    const { item, type } = communityAction;
    if (type === 'purge' && !window.confirm(`Окончательно удалить «${item.title}»? Будут удалены связанные голоса, избранное и история сообщества. Это действие нельзя отменить.`)) return;
    communityActionInFlightRef.current = true;
    setCommunityActionSaving(true);
    try {
      await api(type === 'freeze' ? 'admin_freeze' : type === 'restore' ? 'admin_restore' : type === 'purge' ? 'admin_purge' : 'admin_delete', {
        id: item.id, reason: communityActionReason.trim(),
      });
      setCommunityAction(null);
      setCommunityActionReason('');
      setDetails(null);
      await reloadEverything();
      notify(type === 'freeze' ? 'Сообщество заморожено.' : type === 'restore' ? 'Сообщество восстановлено в каталоге.' : type === 'purge' ? 'Сообщество окончательно удалено.' : 'Сообщество перемещено в архив.');
    } catch (err) {
      notify(err.message || 'Не удалось выполнить действие.');
    } finally {
      communityActionInFlightRef.current = false;
      setCommunityActionSaving(false);
    }
  };

  return {
    moderate, openCommunityReport, startOwnerCommunityRequest, submitCommunityReport,
    resolveCommunityReport, moderateEdit, openCommunityAction, adminDelete, adminFreeze,
    adminRestore, adminPurge, submitCommunityAction,
  };
}
