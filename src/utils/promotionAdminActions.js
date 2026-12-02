export function createPromotionAdminActions({
  api, notify, promotionAdminCommunityId, promotionAdminDuration, promotionAdminAllowReplacement,
  promotionAdminConfirm, promotionAdminConfirming, promotionAdminSelected, promotionAdminDayDelta,
  promotionAdminForeverDraft, promotionAdminFiniteDays, loadPromotionAdmin, loadPromotions,
  removePromotion, setPromotionAdminSaving, setPromotionAdminCommunityId,
  setPromotionAdminAllowReplacement, setPromotionAdminSelected, setPromotionAdminDayDelta,
  setPromotionAdminForeverDraft, setPromotionAdminFiniteDays, setPromotionAdminConfirm,
  setPromotionAdminConfirming,
}) {
  const createAdminPromotion = async () => {
    if (!promotionAdminCommunityId) { notify("Выберите одобренное сообщество."); return false; }
    setPromotionAdminSaving(true);
    try {
      await api("promotion_admin_create", { community_id: Number(promotionAdminCommunityId), duration_days: Number(promotionAdminDuration), allow_paid_replacement: promotionAdminAllowReplacement });
      setPromotionAdminCommunityId("");
      setPromotionAdminAllowReplacement(false);
      await Promise.all([loadPromotionAdmin(), loadPromotions()]);
      notify("Баннер добавлен на главную.");
      return true;
    } catch (err) { notify(err.message || "Не удалось добавить баннер."); return false; }
    finally { setPromotionAdminSaving(false); }
  };

  const openPromotionAdminDetail = (row) => {
    setPromotionAdminSelected(row);
    setPromotionAdminDayDelta(0);
    setPromotionAdminForeverDraft(Number(row.duration_days) === 0 || !row.ends_at);
    setPromotionAdminFiniteDays(7);
    setPromotionAdminConfirm(null);
  };

  const updateAdminPromotion = async (row, adjustDays, forever, finiteDays) => {
    setPromotionAdminConfirming(true);
    try {
      await api("promotion_admin_update", {
        id: row.id, adjust_days: Number(adjustDays), forever: Boolean(forever),
        set_duration_days: Number(finiteDays),
      });
      await Promise.all([loadPromotionAdmin(), loadPromotions()]);
      setPromotionAdminSelected(null);
      setPromotionAdminConfirm(null);
      notify("Изменения размещения сохранены.");
    } catch (err) {
      notify(err.message || "Не удалось изменить баннер.");
    } finally {
      setPromotionAdminConfirming(false);
    }
  };

  const confirmPromotionAdminAction = async () => {
    if (!promotionAdminConfirm || promotionAdminConfirming) return;
    const action = promotionAdminConfirm;
    if (action.type === "save") {
      await updateAdminPromotion(promotionAdminSelected, promotionAdminDayDelta, promotionAdminForeverDraft, promotionAdminFiniteDays);
    } else if (action.type === "remove") {
      setPromotionAdminConfirming(true);
      try { await removePromotion(promotionAdminSelected.id); }
      finally { setPromotionAdminConfirming(false); }
    }
  };

  return { createAdminPromotion, openPromotionAdminDetail, updateAdminPromotion, confirmPromotionAdminAction };
}
