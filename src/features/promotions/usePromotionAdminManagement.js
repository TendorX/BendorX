import { useState } from 'react';

/**
 * Состояние и действия административного управления рекламными размещениями.
 * Пользовательская покупка Stars и общий механизм рекламных слотов остаются отдельно.
 */
export default function usePromotionAdminManagement({
  api,
  notify,
  loadPromotionAdmin,
  loadPromotions,
  role,
}) {
  const [promotionAdminCommunityId, setPromotionAdminCommunityId] = useState('');
  const [promotionAdminCommunityQuery, setPromotionAdminCommunityQuery] = useState('');
  const [promotionAdminDuration, setPromotionAdminDuration] = useState('7');
  const [promotionAdminAllowReplacement, setPromotionAdminAllowReplacement] = useState(false);
  const [promotionAdminSaving, setPromotionAdminSaving] = useState(false);
  const [promotionAdminSelected, setPromotionAdminSelected] = useState(null);
  const [promotionAdminDayDelta, setPromotionAdminDayDelta] = useState(0);
  const [promotionAdminForeverDraft, setPromotionAdminForeverDraft] = useState(false);
  const [promotionAdminFiniteDays, setPromotionAdminFiniteDays] = useState(7);
  const [promotionAdminConfirm, setPromotionAdminConfirm] = useState(null);
  const [promotionAdminConfirming, setPromotionAdminConfirming] = useState(false);
  const [promotionAdminOpen, setPromotionAdminOpen] = useState(false);
  const [promotionAdminAddOpen, setPromotionAdminAddOpen] = useState(false);

  const removePromotion = async (promotionId) => {
    try {
      await api('promotion_remove', { id: promotionId });
      await loadPromotions();
      if (['master_admin', 'admin'].includes(role)) {
        await loadPromotionAdmin().catch(() => {});
      }
      setPromotionAdminSelected(null);
      setPromotionAdminConfirm(null);
      notify('Размещение удалено из баннера.');
    } catch (err) {
      notify(err.message || 'Не удалось убрать размещение.');
    }
  };

  const createAdminPromotion = async () => {
    if (!promotionAdminCommunityId) {
      notify('Выберите одобренное сообщество.');
      return false;
    }
    setPromotionAdminSaving(true);
    try {
      await api('promotion_admin_create', {
        community_id: Number(promotionAdminCommunityId),
        duration_days: Number(promotionAdminDuration),
        allow_paid_replacement: promotionAdminAllowReplacement,
      });
      setPromotionAdminCommunityId('');
      setPromotionAdminAllowReplacement(false);
      await Promise.all([loadPromotionAdmin(), loadPromotions()]);
      notify('Баннер добавлен на главную.');
      return true;
    } catch (err) {
      notify(err.message || 'Не удалось добавить баннер.');
      return false;
    } finally {
      setPromotionAdminSaving(false);
    }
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
      await api('promotion_admin_update', {
        id: row.id,
        adjust_days: Number(adjustDays),
        forever: Boolean(forever),
        set_duration_days: Number(finiteDays),
      });
      await Promise.all([loadPromotionAdmin(), loadPromotions()]);
      setPromotionAdminSelected(null);
      setPromotionAdminConfirm(null);
      notify('Изменения размещения сохранены.');
    } catch (err) {
      notify(err.message || 'Не удалось изменить баннер.');
    } finally {
      setPromotionAdminConfirming(false);
    }
  };

  const confirmPromotionAdminAction = async () => {
    if (!promotionAdminConfirm || promotionAdminConfirming) return;
    const action = promotionAdminConfirm;
    if (action.type === 'save') {
      await updateAdminPromotion(
        promotionAdminSelected,
        promotionAdminDayDelta,
        promotionAdminForeverDraft,
        promotionAdminFiniteDays,
      );
    } else if (action.type === 'remove') {
      setPromotionAdminConfirming(true);
      try {
        await removePromotion(promotionAdminSelected.id);
      } finally {
        setPromotionAdminConfirming(false);
      }
    }
  };

  return {
    promotionAdminCommunityId, setPromotionAdminCommunityId,
    promotionAdminCommunityQuery, setPromotionAdminCommunityQuery,
    promotionAdminDuration, setPromotionAdminDuration,
    promotionAdminAllowReplacement, setPromotionAdminAllowReplacement,
    promotionAdminSaving,
    promotionAdminSelected, setPromotionAdminSelected,
    promotionAdminDayDelta, setPromotionAdminDayDelta,
    promotionAdminForeverDraft, setPromotionAdminForeverDraft,
    promotionAdminFiniteDays, setPromotionAdminFiniteDays,
    promotionAdminConfirm, setPromotionAdminConfirm,
    promotionAdminConfirming,
    promotionAdminOpen, setPromotionAdminOpen,
    promotionAdminAddOpen, setPromotionAdminAddOpen,
    removePromotion,
    createAdminPromotion,
    openPromotionAdminDetail,
    updateAdminPromotion,
    confirmPromotionAdminAction,
  };
}
