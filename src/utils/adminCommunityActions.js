export function createAdminCommunityActions({
  api,
  notify,
  me,
  ownerVerifiedSaving,
  setOwnerVerifiedSaving,
  setDetails,
  setAdminInsights,
  setAdminInsightsLoading,
  setAdminItems,
  setAdminEditReason,
  setEditingPublication,
  setEditDraft,
  setEditImageFile,
  setEditImagePreview,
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
    if (!item?.id || ownerVerifiedSaving || !["master_admin", "admin"].includes(me?.role)) return;
    setOwnerVerifiedSaving(true);
    try {
      const saved = await api("admin_set_owner_verified", { id: item.id, verified });
      const nextValue = Boolean(saved?.owner_verified);
      setDetails(current => current && Number(current.id) === Number(item.id)
        ? { ...current, owner_verified: nextValue }
        : current);
      setAdminItems(current => current.map(row => Number(row.id) === Number(item.id)
        ? { ...row, owner_verified: nextValue }
        : row));
      notify(nextValue ? "Владелец сообщества подтверждён." : "Подтверждение владельца отключено.");
    } catch (err) {
      notify(err.message || "Не удалось изменить подтверждение владельца.");
    } finally {
      setOwnerVerifiedSaving(false);
    }
  };

  const openAdminEdit = (item) => {
    setDetails(null);
    setAdminEditReason('');
    setEditingPublication({ ...item, is_admin_edit: true });
    setEditDraft({
      title: item.title || '',
      description: item.description || '',
      website_url: item.website_url || '',
      kind: item.kind === 'bot' ? 'bot' : item.kind === 'channel' ? 'channel' : 'group',
      category_ids: (item.category_ids || (item.category_id ? [item.category_id] : [])).map(Number),
      avatar_path: item.avatar_path || ''
    });
    setEditImageFile(null);
    setEditImagePreview('');
  };

  return { openAdminCommunity, setAdminOwnerVerified, openAdminEdit };
}
