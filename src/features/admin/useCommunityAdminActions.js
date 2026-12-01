/** Административный просмотр сообщества, подтверждение владельца и аналитика публикации. */
export default function useCommunityAdminActions({
  api, notify, me, ownerVerifiedSaving, setOwnerVerifiedSaving,
  setDetails, setAdminInsights, setAdminInsightsLoading, setAdminItems,
  setSelectedPublication, setPublicationStats, setPublicationStatsLoading, setTab,
}) {
  const openAdminCommunity = async (item) => {
    setDetails({ ...item, is_admin_preview: true });
    setAdminInsights(null);
    setAdminInsightsLoading(true);
    try { setAdminInsights(await api('admin_community_insights', { id: item.id })); }
    catch (err) { notify(err.message || 'Не удалось загрузить историю сообщества.'); }
    finally { setAdminInsightsLoading(false); }
  };

  const setAdminOwnerVerified = async (item, verified) => {
    if (!item?.id || ownerVerifiedSaving || !['master_admin', 'admin'].includes(me?.role)) return;
    setOwnerVerifiedSaving(true);
    try {
      const saved = await api('admin_set_owner_verified', { id: item.id, verified });
      const nextValue = Boolean(saved?.owner_verified);
      setDetails(current => current && Number(current.id) === Number(item.id)
        ? { ...current, owner_verified: nextValue }
        : current);
      setAdminItems(current => current.map(row => Number(row.id) === Number(item.id)
        ? { ...row, owner_verified: nextValue }
        : row));
      notify(nextValue ? 'Владелец сообщества подтверждён.' : 'Подтверждение владельца отключено.');
    } catch (err) {
      notify(err.message || 'Не удалось изменить подтверждение владельца.');
    } finally {
      setOwnerVerifiedSaving(false);
    }
  };

  const openPublication = async (item) => {
    setSelectedPublication(item);
    setPublicationStats(null);
    setPublicationStatsLoading(true);
    setTab('publication-detail');
    try {
      const result = await api('community_stats', { id: item.id });
      setPublicationStats(result);
    } catch (err) {
      notify(err.message || 'Не удалось загрузить статистику');
    } finally {
      setPublicationStatsLoading(false);
    }
  };

  return { openAdminCommunity, setAdminOwnerVerified, openPublication };
}
