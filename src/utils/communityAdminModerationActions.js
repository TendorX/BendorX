export function createCommunityAdminModerationActions({
  api,
  communityAction,
  communityActionReason,
  setCommunityAction,
  setCommunityActionReason,
  setCommunityActionSaving,
  setDetails,
  reloadEverything,
  notify,
}) {
  const openCommunityAction = (item, type) => {
    setCommunityAction({ item, type });
    setCommunityActionReason('');
  };

  const adminDelete = (item) => openCommunityAction(item, 'delete');
  const adminFreeze = (item) => openCommunityAction(item, 'freeze');
  const adminRestore = (item) => openCommunityAction(item, 'restore');
  const adminPurge = (item) => openCommunityAction(item, 'purge');

  const submitCommunityAction = async () => {
    if (!communityAction || communityActionReason.trim().length < 3) return;
    const { item, type } = communityAction;
    if (type === 'purge' && !window.confirm(`Окончательно удалить «${item.title}»? Будут удалены связанные голоса, избранное и история сообщества. Это действие нельзя отменить.`)) return;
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
      setCommunityActionSaving(false);
    }
  };

  return { openCommunityAction, adminDelete, adminFreeze, adminRestore, adminPurge, submitCommunityAction };
}
