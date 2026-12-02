export function createModerationFlowActions({
  api,
  reloadEverything,
  notify,
  setRejecting,
  setRejectReason,
  setSelectedQueueItem,
  details,
  setDetails,
  setReportCategory,
  setReportReason,
  setReportMode,
  setReportOpen,
  setSupportSelectedTicketId,
  setSupportCategory,
  setSupportSubject,
  setSupportMessage,
  setSupportCreateOpen,
  setTab,
}) {
  const moderate = async (item, status, reason = '') => {
    try {
      await api('moderate', { id: item.id, status, reason });
      setRejecting(null);
      setRejectReason('');
      setSelectedQueueItem(null);
      await reloadEverything();
      notify(status === 'approved' ? 'Сообщество опубликовано' : 'Статус обновлён');
    } catch (err) { notify(err.message); }
  };

  const openCommunityReport = async () => {
    if (!details?.id) return;
    try {
      const ownerStatus = await api('community_owner_status', { id: details.id });
      const currentDetails = { ...details, owner_verified: Boolean(ownerStatus?.owner_verified) };
      setDetails(currentDetails);
      setReportCategory('spam');
      setReportReason('');
      setReportMode(currentDetails.owner_verified ? 'report' : 'choose');
      setReportOpen(true);
    } catch (err) {
      notify(err.message || 'Не удалось проверить статус владельца сообщества.');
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
      `Здравствуйте! Я владелец сообщества «${communityTitle}». Оно было опубликовано в каталоге Bendor-X без моего разрешения. Прошу связаться со мной, чтобы подтвердить мои права на сообщество и разобраться в ситуации.\nСсылка на сообщество: ${communityLink}\nКонтактный Telegram-аккаунт для связи указан в описании сообщества.`
    );
    setSupportCreateOpen(true);
    setTab('support');
  };

  return { moderate, openCommunityReport, startOwnerCommunityRequest };
}
