import { useRef } from 'react';

/** Административный просмотр сообщества, подтверждение владельца и аналитика публикации. */
export default function useCommunityAdminActions({
  api, notify, me, ownerVerifiedSaving, setOwnerVerifiedSaving,
  setDetails, setAdminInsights, setAdminInsightsLoading, setAdminItems,
  setSelectedPublication, setPublicationStats, setPublicationStatsLoading, setTab,
}) {
  const adminInsightsRequestIdRef = useRef(0);
  const publicationStatsRequestIdRef = useRef(0);
  const ownerVerificationInFlightRef = useRef(false);

  const openAdminCommunity = async (item) => {
    const requestId = ++adminInsightsRequestIdRef.current;
    setDetails({ ...item, is_admin_preview: true });
    setAdminInsights(null);
    setAdminInsightsLoading(true);
    try {
      const result = await api('admin_community_insights', { id: item.id });
      if (requestId === adminInsightsRequestIdRef.current) setAdminInsights(result);
    } catch (err) {
      if (requestId === adminInsightsRequestIdRef.current) {
        notify(err.message || 'Не удалось загрузить историю сообщества.');
      }
    } finally {
      if (requestId === adminInsightsRequestIdRef.current) setAdminInsightsLoading(false);
    }
  };

  const setAdminOwnerVerified = async (item, verified) => {
    if (!item?.id || ownerVerifiedSaving || ownerVerificationInFlightRef.current || !['master_admin', 'admin'].includes(me?.role)) return;
    ownerVerificationInFlightRef.current = true;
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
      ownerVerificationInFlightRef.current = false;
      setOwnerVerifiedSaving(false);
    }
  };

  const openPublication = async (item) => {
    const requestId = ++publicationStatsRequestIdRef.current;
    setSelectedPublication(item);
    setPublicationStats(null);
    setPublicationStatsLoading(true);
    setTab('publication-detail');
    try {
      const result = await api('community_stats', { id: item.id });
      if (requestId === publicationStatsRequestIdRef.current) setPublicationStats(result);
    } catch (err) {
      if (requestId === publicationStatsRequestIdRef.current) {
        notify(err.message || 'Не удалось загрузить статистику');
      }
    } finally {
      if (requestId === publicationStatsRequestIdRef.current) setPublicationStatsLoading(false);
    }
  };

  return { openAdminCommunity, setAdminOwnerVerified, openPublication };
}
