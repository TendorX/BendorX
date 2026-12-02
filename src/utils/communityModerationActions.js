export function createCommunityModerationActions({
  api,
  details,
  reportSubmitting,
  setReportSubmitting,
  reportCategory,
  reportReason,
  setReportOpen,
  setReportReason,
  notify,
  reportReviewComment,
  setSelectedQueueItem,
  setReportActionItem,
  setReportActionReason,
  reloadEverything,
  setRejecting,
  setRejectReason,
}) {
  const submitCommunityReport = async (event) => {
    event?.preventDefault?.();
    if (!details?.id || reportSubmitting) return;
    if (reportCategory === 'other' && reportReason.trim().length < 3) {
      return notify('Опиши причину жалобы минимум тремя символами.');
    }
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
      setReportSubmitting(false);
    }
  };

  const resolveCommunityReport = async (item, status, action = 'none', actionComment = '') => {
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
    }
  };

  const moderateEdit = async (item, status, reason = '') => {
    try {
      await api('moderate_edit', { revision_id: item.revision_id || item.id, status, reason });
      setRejecting(null); setRejectReason(''); setSelectedQueueItem(null);
      await reloadEverything();
      notify(status === 'approved' ? 'Новая версия профиля опубликована' : 'Изменения отклонены. Старый профиль сохранён.');
    } catch (err) { notify(err.message); }
  };

  return { submitCommunityReport, resolveCommunityReport, moderateEdit };
}
