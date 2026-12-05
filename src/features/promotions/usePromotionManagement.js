import { useCallback, useRef } from 'react';
import { parseTelegramLink } from '../../utils/telegram.js';

/** Управление публичными рекламными размещениями и их покупкой через Telegram Stars. */
export default function usePromotionManagement({
  api, notify, initData, me, tg, supabase,
  promotionTelegramLink, promotionCommunityId, promotionDuration,
  promotionAdminCommunityId, promotionAdminDuration, promotionAdminAllowReplacement,
  promotionAdminSelected, promotionAdminDayDelta, promotionAdminForeverDraft,
  promotionAdminFiniteDays, promotionAdminConfirm, promotionAdminConfirming,
  setActivePromotions, setPromotionAdminRows, setPromotionAdminSelected,
  setPromotionAdminConfirm, setPromotionPreviewLoading, setPromotionPreview,
  setPromotionAvatarPath, setPromotionCommunityId, setPromotionPreviewMessage,
  setPromotionPurchasing, setPromotionOpen, setPromotionAdminSaving,
  setPromotionAdminCommunityId, setPromotionAdminAllowReplacement,
  setPromotionAdminDayDelta, setPromotionAdminForeverDraft, setPromotionAdminFiniteDays,
  setPromotionAdminConfirming,
}) {
  const promotionPurchaseInFlightRef = useRef(false);
  const promotionPreviewRequestIdRef = useRef(0);
  const promotionsListRequestIdRef = useRef(0);
  const promotionAdminListRequestIdRef = useRef(0);
  const promotionAdminCreateInFlightRef = useRef(false);
  const promotionAdminUpdateInFlightRef = useRef(new Set());
  const promotionAdminRemoveInFlightRef = useRef(new Set());

  const loadPromotions = useCallback(async () => {
    const requestId = ++promotionsListRequestIdRef.current;
    if (!initData) { setActivePromotions([]); return; }
    const rows = await api('active_promotions');
    if (requestId === promotionsListRequestIdRef.current) setActivePromotions(rows || []);
  }, [api, initData, setActivePromotions]);

  const loadPromotionAdmin = useCallback(async () => {
    const requestId = ++promotionAdminListRequestIdRef.current;
    if (!initData || !['master_admin', 'admin'].includes(me?.role)) return;
    const rows = await api('promotion_admin_list');
    if (requestId === promotionAdminListRequestIdRef.current) setPromotionAdminRows(rows || []);
  }, [api, initData, me?.role, setPromotionAdminRows]);

  const removePromotion = async (promotionId) => {
    const lockKey = String(promotionId ?? '');
    if (!lockKey || promotionAdminRemoveInFlightRef.current.has(lockKey)) return;
    promotionAdminRemoveInFlightRef.current.add(lockKey);
    try {
      await api('promotion_remove', { id: promotionId });
      await loadPromotions();
      if (['master_admin', 'admin'].includes(me?.role)) await loadPromotionAdmin().catch(() => {});
      setPromotionAdminSelected(null);
      setPromotionAdminConfirm(null);
      notify('Размещение удалено из баннера.');
    } catch (err) {
      notify(err.message || 'Не удалось убрать размещение.');
    } finally {
      promotionAdminRemoveInFlightRef.current.delete(lockKey);
    }
  };

  const fetchPromotionTelegramInfo = async () => {
    const username = parseTelegramLink(promotionTelegramLink);
    if (!username) return notify('Введи корректную публичную ссылку t.me или @username.');
    const requestId = ++promotionPreviewRequestIdRef.current;
    setPromotionPreviewLoading(true);
    setPromotionPreview(null);
    setPromotionAvatarPath('');
    setPromotionCommunityId('');
    setPromotionPreviewMessage('');
    try {
      const info = await api('telegram_preview', { username });
      if (requestId !== promotionPreviewRequestIdRef.current) return;
      let avatarPath = '';
      if (info.avatar_data) {
        const avatarBlob = await (await fetch(info.avatar_data)).blob();
        if (requestId !== promotionPreviewRequestIdRef.current) return;
        const signed = await api('upload_url');
        if (requestId !== promotionPreviewRequestIdRef.current) return;
        const { error: uploadError } = await supabase.storage.from('community-media').uploadToSignedUrl(
          signed.path, signed.token, avatarBlob, { contentType: avatarBlob.type || 'image/jpeg' }
        );
        if (uploadError) throw new Error('Не удалось сохранить фотографию канала: ' + uploadError.message);
        avatarPath = signed.path;
      }
      if (requestId !== promotionPreviewRequestIdRef.current) return;
      setPromotionAvatarPath(avatarPath);
      setPromotionPreview(info);
      setPromotionPreviewMessage('Данные загружены. Канал можно сразу разместить в баннере — публикация в каталоге не требуется.');
    } catch (err) {
      if (requestId === promotionPreviewRequestIdRef.current) {
        notify(err.message || 'Не удалось получить информацию из Telegram.');
      }
    } finally {
      if (requestId === promotionPreviewRequestIdRef.current) setPromotionPreviewLoading(false);
    }
  };

  const startPromotionPurchase = async () => {
    if (!promotionCommunityId) return notify('Сначала выберите опубликованное сообщество.');
    if (!tg?.openInvoice) return notify('Откройте Bendor-X в актуальной версии Telegram, чтобы оплатить Stars.');
    if (promotionPurchaseInFlightRef.current) return;
    promotionPurchaseInFlightRef.current = true;
    setPromotionPurchasing(true);
    let waitingForInvoiceResult = false;
    try {
      const result = await api('promotion_invoice', {
        community_id: Number(promotionCommunityId),
        duration_days: Number(promotionDuration)
      });
      const expectedCommunityId = Number(promotionCommunityId);
      waitingForInvoiceResult = true;
      tg.openInvoice(result.invoice_url, async (status) => {
        try {
          if (status === 'paid') {
            notify('Оплата получена. Проверяем активацию рекламы…');
            setPromotionOpen(false);
            let activated = false;
            for (let attempt = 0; attempt < 7; attempt += 1) {
              if (attempt > 0) await new Promise(resolve => window.setTimeout(resolve, 1200));
              try {
                const requestId = ++promotionsListRequestIdRef.current;
                const rows = await api('active_promotions');
                if (requestId === promotionsListRequestIdRef.current) {
                  setActivePromotions(rows || []);
                }
                if ((rows || []).some(item => Number(item.community_id) === expectedCommunityId)) {
                  activated = true;
                  break;
                }
              } catch {}
            }
            if (activated) notify('Реклама активирована и уже отображается на главной странице.');
            else notify('Оплата прошла. Активация ещё обрабатывается — постер обновится автоматически.');
          } else if (status === 'failed') notify('Не удалось провести оплату. Попробуйте ещё раз.');
          else if (status === 'cancelled') notify('Оплата отменена.');
        } finally {
          waitingForInvoiceResult = false;
          promotionPurchaseInFlightRef.current = false;
          setPromotionPurchasing(false);
        }
      });
    } catch (err) {
      waitingForInvoiceResult = false;
      promotionPurchaseInFlightRef.current = false;
      setPromotionPurchasing(false);
      notify(err.message || 'Не удалось создать счёт');
    } finally {
      if (!waitingForInvoiceResult) {
        promotionPurchaseInFlightRef.current = false;
        setPromotionPurchasing(false);
      }
    }
  };

  const createAdminPromotion = async () => {
    if (!promotionAdminCommunityId) { notify('Выберите одобренное сообщество.'); return false; }
    if (promotionAdminCreateInFlightRef.current) return false;
    promotionAdminCreateInFlightRef.current = true;
    setPromotionAdminSaving(true);
    try {
      await api('promotion_admin_create', {
        community_id: Number(promotionAdminCommunityId),
        duration_days: Number(promotionAdminDuration),
        allow_paid_replacement: promotionAdminAllowReplacement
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
      promotionAdminCreateInFlightRef.current = false;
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
    const lockKey = String(row?.id ?? '');
    if (!lockKey || promotionAdminUpdateInFlightRef.current.has(lockKey)) return;
    promotionAdminUpdateInFlightRef.current.add(lockKey);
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
      promotionAdminUpdateInFlightRef.current.delete(lockKey);
      setPromotionAdminConfirming(false);
    }
  };

  const confirmPromotionAdminAction = async () => {
    if (!promotionAdminConfirm || promotionAdminConfirming) return;
    if (promotionAdminConfirm.type === 'save') {
      await updateAdminPromotion(
        promotionAdminSelected, promotionAdminDayDelta,
        promotionAdminForeverDraft, promotionAdminFiniteDays
      );
    } else if (promotionAdminConfirm.type === 'remove') {
      setPromotionAdminConfirming(true);
      try { await removePromotion(promotionAdminSelected.id); }
      finally { setPromotionAdminConfirming(false); }
    }
  };

  return {
    loadPromotions, loadPromotionAdmin, removePromotion, fetchPromotionTelegramInfo,
    startPromotionPurchase, createAdminPromotion, openPromotionAdminDetail,
    updateAdminPromotion, confirmPromotionAdminAction,
  };
}
