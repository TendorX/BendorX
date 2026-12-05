import { useEffect } from 'react';

/** Системная навигация Mini App: Telegram BackButton, Android Back и возврат из фона. */
export default function useAppNavigation({ tg, notify, state }) {
  const {
    supportAdminSelectedId, setSupportAdminSelectedId, supportAdminReplyDraft, setSupportAdminReplyDraft,
    supportAdminOpen, setSupportAdminOpen, supportSelectedTicketId, setSupportSelectedTicketId,
    supportReplyDraft, setSupportReplyDraft, supportCreateOpen, setSupportCreateOpen,
    reportOpen, setReportOpen, details, setDetails, promotionOpen, setPromotionOpen,
    promoPostOpen, setPromoPostOpen, editingPublication, setEditingPublication, editSubmitting,
    selectedQueueItem, setSelectedQueueItem, selectedPublication, setSelectedPublication,
    rejecting, setRejecting, reportActionItem, setReportActionItem, communityAction,
    setCommunityAction, communityActionSaving, connectedCommunitiesOpen, setConnectedCommunitiesOpen,
    addCategoriesOpen, setAddCategoriesOpen, showThemePicker, setShowThemePicker,
    searchOpen, setSearchOpen, mobileMenu, setMobileMenu, profilePage, setProfilePage,
    tab, setTab, homeExitArmed, setHomeExitArmed,
  } = state;

  const canHandleAppBack = Boolean(
    supportAdminSelectedId || supportAdminOpen || supportSelectedTicketId || supportCreateOpen ||
    reportOpen || details || promotionOpen || promoPostOpen || editingPublication ||
    selectedQueueItem || selectedPublication || rejecting || reportActionItem || communityAction ||
    connectedCommunitiesOpen || addCategoriesOpen || showThemePicker || searchOpen || mobileMenu ||
    profilePage !== 'main' || tab !== 'home'
  );

  const handleAppBack = () => {
    if (supportAdminSelectedId) { setSupportAdminSelectedId(null); setSupportAdminReplyDraft(''); return; }
    if (supportAdminOpen) { setSupportAdminOpen(false); setSupportAdminSelectedId(null); setSupportAdminReplyDraft(''); return; }
    if (supportSelectedTicketId) { setSupportSelectedTicketId(null); setSupportReplyDraft(''); return; }
    if (supportCreateOpen) { setSupportCreateOpen(false); return; }
    if (reportOpen) { setReportOpen(false); return; }
    if (details) { setDetails(null); return; }
    if (promotionOpen) { setPromotionOpen(false); return; }
    if (promoPostOpen) { setPromoPostOpen(false); return; }
    if (editingPublication) { if (!editSubmitting) setEditingPublication(null); return; }
    if (selectedQueueItem) { setSelectedQueueItem(null); return; }
    if (selectedPublication) { setSelectedPublication(null); return; }
    if (rejecting) { setRejecting(null); return; }
    if (reportActionItem) { setReportActionItem(null); return; }
    if (communityAction && !communityActionSaving) { setCommunityAction(null); return; }
    if (connectedCommunitiesOpen) { setConnectedCommunitiesOpen(false); return; }
    if (addCategoriesOpen) { setAddCategoriesOpen(false); return; }
    if (showThemePicker) { setShowThemePicker(false); return; }
    if (searchOpen) { setSearchOpen(false); return; }
    if (mobileMenu) { setMobileMenu(false); return; }
    if (profilePage !== 'main') { setProfilePage('main'); return; }
    if (tab === 'category-subscriptions' || tab === 'suggestions') { setTab('profile'); return; }
    if (tab !== 'home') { setTab('home'); setHomeExitArmed(false); return; }
    if (window.scrollY > 8) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!homeExitArmed) {
      setHomeExitArmed(true);
      notify('Нажмите «Назад» ещё раз, чтобы выйти из Bendor-X.');
      try { tg?.BackButton?.hide?.(); } catch {}
    }
  };

  useEffect(() => {
    const restoreBackButton = () => {
      if (document.visibilityState !== 'visible') return;
      setHomeExitArmed(false);
      try { tg?.BackButton?.show?.(); } catch {}
    };
    window.addEventListener('focus', restoreBackButton);
    window.addEventListener('pageshow', restoreBackButton);
    document.addEventListener('visibilitychange', restoreBackButton);
    try { tg?.onEvent?.('activated', restoreBackButton); } catch {}
    return () => {
      window.removeEventListener('focus', restoreBackButton);
      window.removeEventListener('pageshow', restoreBackButton);
      document.removeEventListener('visibilitychange', restoreBackButton);
      try { tg?.offEvent?.('activated', restoreBackButton); } catch {}
    };
  }, []);

  useEffect(() => {
    if (!window.history.state?.bendorxBack) {
      window.history.pushState({ ...(window.history.state || {}), bendorxBack: true }, '');
    }
    const onPopState = () => {
      if (canHandleAppBack) {
        handleAppBack();
        window.history.pushState({ ...(window.history.state || {}), bendorxBack: true }, '');
        return;
      }
      if (window.scrollY > 8) {
        window.history.pushState({ ...(window.history.state || {}), bendorxBack: true }, '');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (!homeExitArmed) {
        window.history.pushState({ ...(window.history.state || {}), bendorxBack: true }, '');
        setHomeExitArmed(true);
        notify('Нажмите «Назад» ещё раз, чтобы выйти из Bendor-X.');
        try { tg?.BackButton?.hide?.(); } catch {}
        return;
      }
    };
    window.addEventListener('popstate', onPopState);
    try {
      if (canHandleAppBack || !homeExitArmed) tg?.BackButton?.show?.();
      else tg?.BackButton?.hide?.();
      tg?.BackButton?.onClick?.(handleAppBack);
    } catch {}
    return () => {
      window.removeEventListener('popstate', onPopState);
      try { tg?.BackButton?.offClick?.(handleAppBack); } catch {}
    };
  }, [
    canHandleAppBack, tab, profilePage, supportAdminSelectedId, supportAdminOpen,
    supportSelectedTicketId, supportCreateOpen, reportOpen, details, promotionOpen,
    promoPostOpen, editingPublication, editSubmitting, selectedQueueItem,
    selectedPublication, rejecting, reportActionItem, communityAction,
    communityActionSaving, connectedCommunitiesOpen, addCategoriesOpen,
    showThemePicker, searchOpen, mobileMenu, homeExitArmed, notify
  ]);
}
