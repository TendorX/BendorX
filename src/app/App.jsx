import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, Bookmark, Check, Headset, Flag, ChevronLeft,
  ChevronRight, ExternalLink, FileText, Flame, Home, LayoutDashboard, LoaderCircle,
  List, MessageCircle, Plus, RefreshCw, Search, Send, ShieldCheck, Star, ThumbsUp,
  Trash2, Trophy, Users, X, Pencil, CircleAlert
} from 'lucide-react';
import { CFG, supabase, tg, API_URL } from '../services/supabase/client.js';
import { STAFF, REPORT_CATEGORIES, STATUS, CARD_THEMES } from '../config/appConfig.js';
import { fmt, telegramLink, isTelegramDestination, parseTelegramLink } from '../utils/telegram.js';
import { BootLoader, EmptyState, Metric, SubscriptionGate, TelegramGate } from '../components/common/AppOverlays.jsx';
import PageHeaderComponent from '../components/common/PageHeader.jsx';
import CommunityCard from '../features/communities/components/CommunityCard.jsx';
import useCommunityActions from '../features/communities/hooks/useCommunityActions.js';
import useCommunityPresentation from '../features/communities/hooks/useCommunityPresentation.js';
import HomePage from '../features/home/HomePage.jsx';
import CatalogPage from '../features/catalog/CatalogPage.jsx';
import useCatalogData from '../features/catalog/useCatalogData.js';
import RatingPage from '../features/rating/RatingPage.jsx';
import PublicationAnalyticsPage from '../features/profile/PublicationAnalyticsPage.jsx';
import ProfilePage from '../features/profile/ProfilePage.jsx';
import useSupportState from '../features/support/useSupportState.js';
import useSupportActions from '../features/support/useSupportActions.js';
import SupportPage from '../features/support/SupportPage.jsx';
import NotificationsPage from '../features/notifications/NotificationsPage.jsx';
import AddCommunityPage from '../features/communities/AddCommunityPage.jsx';
import AdminPage from '../features/admin/AdminPage.jsx';
import useAdminCommunityData from '../features/admin/useAdminCommunityData.js';
import PromotionModals from '../features/promotions/PromotionModals.jsx';
import CommunityEditModal from '../features/communities/CommunityEditModal.jsx';
import ModerationModals from '../features/moderation/ModerationModals.jsx';
/**
 * Корневой координатор Bendor-X.
 *
 * Здесь связываются состояние приложения, загрузка данных и пользовательские действия.
 * Повторно используемые компоненты и основные страницы вынесены в src/components и src/features.
 * Новые крупные сценарии следует оформлять отдельными hooks или feature-модулями.
 */

export default function App() {
  // ── 1. Состояние приложения и навигация ───────────────────────────────
  const [tab, setTab] = useState('home');
  const [homeExitArmed, setHomeExitArmed] = useState(false);
  const [showCatalogTopButton, setShowCatalogTopButton] = useState(false);
  useEffect(() => {
    // При переходе на другой раздел открываем его с начала страницы.
    window.scrollTo(0, 0);
    const updateCatalogTopButton = () => setShowCatalogTopButton(tab === 'catalog' && window.scrollY > 320);
    updateCatalogTopButton();
    window.addEventListener('scroll', updateCatalogTopButton, { passive: true });
    return () => window.removeEventListener('scroll', updateCatalogTopButton);
  }, [tab]);
  const [categories, setCategories] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardMetric, setLeaderboardMetric] = useState('votes');
  const [leaderboardPeriod, setLeaderboardPeriod] = useState('all');
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [promotionOpen, setPromotionOpen] = useState(false);
  const [promotionCommunityId, setPromotionCommunityId] = useState('');
  const [promotionTelegramLink, setPromotionTelegramLink] = useState('');
  const [promotionPreview, setPromotionPreview] = useState(null);
  const [promotionAvatarPath, setPromotionAvatarPath] = useState('');
  const [promotionPreviewLoading, setPromotionPreviewLoading] = useState(false);
  const [promotionPreviewMessage, setPromotionPreviewMessage] = useState('');
  const [promotionDuration, setPromotionDuration] = useState('3');
  const [promotionPurchasing, setPromotionPurchasing] = useState(false);
  const [activePromotions, setActivePromotions] = useState([]);
  const [promotionAdminRows, setPromotionAdminRows] = useState([]);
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
  const [media, setMedia] = useState({});
  const [me, setMe] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loaderAnimationDone, setLoaderAnimationDone] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLoaderAnimationDone(true), 2200);
    return () => window.clearTimeout(timer);
  }, []);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('top');
  const [details, setDetails] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMode, setReportMode] = useState('choose');
  const [reportCategory, setReportCategory] = useState('spam');
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [selectedPublication, setSelectedPublication] = useState(null);
  const [publicationStats, setPublicationStats] = useState(null);
  const [publicationStatsLoading, setPublicationStatsLoading] = useState(false);
  const [editingPublication, setEditingPublication] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [editImageFile, setEditImageFile] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [profilePage, setProfilePage] = useState('main');
  const [add, setAdd] = useState({ title: '', link: '', website_url: '', description: '', category_ids: [], kind: 'channel', tags: '', card_theme: 'violet', card_emoji: null });
  const [connectedCommunities, setConnectedCommunities] = useState([]);
  const [connectedCommunitiesOpen, setConnectedCommunitiesOpen] = useState(false);
  const [connectedCommunitiesLoading, setConnectedCommunitiesLoading] = useState(false);
  const [privateCommunityChatId, setPrivateCommunityChatId] = useState('');
  const [connectedCommunityChatId, setConnectedCommunityChatId] = useState('');
  const [addCategoriesOpen, setAddCategoriesOpen] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [promoPostCommunity, setPromoPostCommunity] = useState(null);
  const [promoPostOpen, setPromoPostOpen] = useState(false);
  const [promoPostStep, setPromoPostStep] = useState('intro');
  const [promoPostChats, setPromoPostChats] = useState([]);
  const [promoPostChatId, setPromoPostChatId] = useState('');
  const [promoPostText, setPromoPostText] = useState('');
  const [promoPostLoading, setPromoPostLoading] = useState(false);
  const [promoPostPublishing, setPromoPostPublishing] = useState(false);
  const [promoPostResult, setPromoPostResult] = useState(null);
  const [fetchingTelegramInfo, setFetchingTelegramInfo] = useState(false);
  const [telegramInfoLoaded, setTelegramInfoLoaded] = useState(false);
  const [telegramAvatarLoaded, setTelegramAvatarLoaded] = useState(false);
  const telegramPreviewRequestRef = useRef(0);
  const [queue, setQueue] = useState([]);
  const [selectedQueueItem, setSelectedQueueItem] = useState(null);
  const [stats, setStats] = useState(null);
  const [adminItems, setAdminItems] = useState([]);
  const [ownerVerifiedSaving, setOwnerVerifiedSaving] = useState(false);
  const [adminCommunityTab, setAdminCommunityTab] = useState('active');
  const [adminCommunityQuery, setAdminCommunityQuery] = useState('');
  const [staffQuery, setStaffQuery] = useState('');
  const [staffResult, setStaffResult] = useState(null);
  const [staffMembers, setStaffMembers] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reportReviewComment, setReportReviewComment] = useState('');
  const [reportActionItem, setReportActionItem] = useState(null);
  const [reportActionChoice, setReportActionChoice] = useState('none');
  const [reportActionReason, setReportActionReason] = useState('');
  const [communityAction, setCommunityAction] = useState(null);
  const [communityActionReason, setCommunityActionReason] = useState('');
  const [communityActionSaving, setCommunityActionSaving] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showAllHomeCategories, setShowAllHomeCategories] = useState(false);
  const [surpriseState, setSurpriseState] = useState({ phase: 'idle', item: null, preview: null });
  const surpriseWindowRef = useRef(null);
  const surpriseWinnerRef = useRef(null);
  const surprisePopupRef = useRef(null);
  const [voteNoticeIds, setVoteNoticeIds] = useState(() => new Set());
  const [notesDeleting, setNotesDeleting] = useState(false);
  const [adminInsights, setAdminInsights] = useState(null);
  const [adminInsightsLoading, setAdminInsightsLoading] = useState(false);
  const [adminEditReason, setAdminEditReason] = useState('');
  const supportState = useSupportState();
  const {
    supportTickets, setSupportTickets,
    supportUnread, setSupportUnread,
    supportAdminUnread, setSupportAdminUnread,
    supportLoading, setSupportLoading,
    supportCreateOpen, setSupportCreateOpen,
    supportSubject, setSupportSubject,
    supportCategory, setSupportCategory,
    supportMessage, setSupportMessage,
    supportReplyDraft, setSupportReplyDraft,
    supportSelectedTicketId, setSupportSelectedTicketId,
    supportSending, setSupportSending,
    supportAdminTickets, setSupportAdminTickets,
    supportAdminSelectedId, setSupportAdminSelectedId,
    supportAdminOpen, setSupportAdminOpen,
    supportAdminView, setSupportAdminView,
    supportAdminReplyDraft, setSupportAdminReplyDraft,
    supportAdminSending, setSupportAdminSending,
  } = supportState;

  const initData = tg?.initData || '';
  const telegramUser = tg?.initDataUnsafe?.user || null;
  const isStaff = STAFF.includes(me?.role);
  const canModerate = ['master_admin', 'admin', 'moderator'].includes(me?.role);
  const canManage = ['master_admin', 'admin', 'moderator'].includes(me?.role);
  const votedIds = useMemo(() => new Set((me?.voted || []).map(Number)), [me]);
  const favoriteIds = useMemo(() => new Set((me?.favs || []).map(Number)), [me]);
  const unreadNotes = me?.notes || [];
  const unreadNoteCount = unreadNotes.filter((note) => !note.read_at).length;

  const canHandleAppBack = Boolean(
    supportAdminSelectedId || supportAdminOpen || supportSelectedTicketId || supportCreateOpen ||
    reportOpen || details || promotionOpen || promoPostOpen || editingPublication ||
    selectedQueueItem || selectedPublication || rejecting || reportActionItem || communityAction ||
    connectedCommunitiesOpen || addCategoriesOpen || showThemePicker || searchOpen || mobileMenu ||
    profilePage !== 'main' || tab !== 'home'
  );

  // ── 2. Жизненный цикл Telegram Mini App и системная навигация ────────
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
    if (tab !== 'home') { setTab('home'); setHomeExitArmed(false); return; }
    // On the home screen, first return to the top, then ask for confirmation before exit.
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

  // После возвращения в Mini App сбрасываем подтверждение выхода и восстанавливаем стрелку Telegram.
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

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const api = useCallback(async (action, payload = {}) => {
    if (!initData) throw new Error('Открой Bendor-X через Telegram, чтобы войти в аккаунт.');
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: CFG.anon,
        Authorization: `Bearer ${CFG.anon}`
      },
      body: JSON.stringify({ action, initData, ...payload })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || result.message || `Ошибка сервера (${response.status})`);
    return result.data;
  }, [initData]);

  const { loadPublic, loadLeaderboard } = useCatalogData({
    supabase,
    query,
    category,
    sort,
    leaderboardMetric,
    leaderboardPeriod,
    setCategories,
    setCommunities,
    setMedia,
    setLeaderboard,
    setLeaderboardLoading,
  });

  useEffect(() => {
    if (tab !== 'notifications' || !initData || unreadNoteCount === 0) return;
    let active = true;
    api('notes_read').then(() => {
      if (!active) return;
      const readAt = new Date().toISOString();
      setMe((current) => current ? {
        ...current,
        notes: (current.notes || []).map((note) => note.read_at ? note : { ...note, read_at: readAt })
      } : current);
    }).catch((err) => notify(err.message || 'Не удалось отметить уведомления прочитанными.'));
    return () => { active = false; };
  }, [tab, initData, unreadNoteCount, api, notify]);


  // Обновляем уведомления автоматически, без ручной перезагрузки страницы.
  // В фоне запросы не выполняются; при возвращении в приложение проверяем сразу.
  useEffect(() => {
    if (!initData || !subscription?.subscribed || !me) return undefined;
    let busy = false;
    // ── 3. Уведомления и фоновые обновления ──────────────────────────────
  const syncNotes = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const notes = await api('notes_latest');
        setMe((current) => current ? { ...current, notes: notes || [] } : current);
      } catch {}
      finally { busy = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') syncNotes(); };
    // Сразу синхронизируем список при запуске подписки, затем проверяем каждые 2 секунды.
    syncNotes();
    const interval = window.setInterval(syncNotes, 2000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [api, initData, subscription?.subscribed, Boolean(me)]);

  const loadPromotions = useCallback(async () => {
    if (!initData) { setActivePromotions([]); return; }
    const rows = await api('active_promotions');
    setActivePromotions(rows || []);
  }, [api, initData]);

  // ── 4. Рекламные размещения и покупки ────────────────────────────────
  const removePromotion = async (promotionId) => {
    try {
      await api('promotion_remove', { id: promotionId });
      await loadPromotions();
      if (["master_admin", "admin"].includes(me?.role)) await loadPromotionAdmin().catch(() => {});
      setPromotionAdminSelected(null);
      setPromotionAdminConfirm(null);
      notify('Размещение удалено из баннера.');
    } catch (err) {
      notify(err.message || 'Не удалось убрать размещение.');
    }
  };

  const fetchPromotionTelegramInfo = async () => {
    const username = parseTelegramLink(promotionTelegramLink);
    if (!username) return notify('Введи корректную публичную ссылку t.me или @username.');
    setPromotionPreviewLoading(true);
    setPromotionPreview(null);
    setPromotionAvatarPath('');
    setPromotionCommunityId('');
    setPromotionPreviewMessage('');
    try {
      const info = await api('telegram_preview', { username });
      let avatarPath = '';
      if (info.avatar_data) {
        const avatarBlob = await (await fetch(info.avatar_data)).blob();
        const signed = await api('upload_url');
        const { error: uploadError } = await supabase.storage.from('community-media').uploadToSignedUrl(
          signed.path, signed.token, avatarBlob, { contentType: avatarBlob.type || 'image/jpeg' }
        );
        if (uploadError) throw new Error('Не удалось сохранить фотографию канала: ' + uploadError.message);
        avatarPath = signed.path;
      }
      setPromotionAvatarPath(avatarPath);
      setPromotionPreview(info);
      setPromotionPreviewMessage('Данные загружены. Канал можно сразу разместить в баннере — публикация в каталоге не требуется.');
    } catch (err) {
      notify(err.message || 'Не удалось получить информацию из Telegram.');
    } finally {
      setPromotionPreviewLoading(false);
    }
  };

  const startPromotionPurchase = async () => {
    if (!promotionCommunityId) return notify('Сначала выберите опубликованное сообщество.');
    if (!tg?.openInvoice) return notify('Откройте Bendor-X в актуальной версии Telegram, чтобы оплатить Stars.');
    setPromotionPurchasing(true);
    try {
      const result = await api('promotion_invoice', {
        community_id: Number(promotionCommunityId),
        duration_days: Number(promotionDuration)
      });
      const expectedCommunityId = Number(promotionCommunityId);
      tg.openInvoice(result.invoice_url, async (status) => {
        if (status === 'paid') {
          notify('Оплата получена. Проверяем активацию рекламы…');
          setPromotionOpen(false);
          let activated = false;
          for (let attempt = 0; attempt < 7; attempt += 1) {
            if (attempt > 0) await new Promise(resolve => window.setTimeout(resolve, 1200));
            try {
              const rows = await api('active_promotions');
              setActivePromotions(rows || []);
              if ((rows || []).some(item => Number(item.community_id) === expectedCommunityId)) {
                activated = true;
                break;
              }
            } catch {}
          }
          if (activated) notify('Реклама активирована и уже отображается на главной странице.');
          else notify('Оплата прошла. Активация ещё обрабатывается — постер обновится автоматически.');
        } else if (status === 'failed') {
          notify('Не удалось провести оплату. Попробуйте ещё раз.');
        } else if (status === 'cancelled') {
          notify('Оплата отменена.');
        }
      });
    } catch (err) {
      notify(err.message || 'Не удалось создать счёт');
    } finally {
      setPromotionPurchasing(false);
    }
  };


  // ── 5. Переключение основных разделов ────────────────────────────────
  const openHome = () => {
    setTab('home');
    setQuery('');
    setCategory('all');
    setCategoryQuery('');
    setSort('top');
    loadPublic({ query: '', category: 'all', sort: 'top' });
  };

  const openCategories = () => {
    setTab('catalog');
    setQuery('');
    setCategory('all');
    setCategoryQuery('');
    setSort('top');
    loadPublic({ query: '', category: 'all', sort: 'top' });
  };

  // При каждом возврате на главную загружаем полный каталог,
  // чтобы выбранная в разделе категорий тема не оставалась активным фильтром.
  useEffect(() => {
    if (tab !== 'home') return;
    loadPublic({ query, category: 'all', sort: 'top' }).catch((err) => notify(err.message));
  }, [tab]);


  const loadMe = useCallback(async () => {
    if (!initData) { setMe(null); return; }
    const [data, edits, tickets] = await Promise.all([api('me'), api('my_edits'), api('support_list')]);
    setMe(data ? { ...data, community_edits: edits || [] } : null);
    setSupportTickets(tickets || []);
    setSupportUnread((tickets || []).some(ticket => ticket.unread_for_user));
  }, [api, initData]);

  const loadPromotionAdmin = useCallback(async () => {
    if (!initData || !["master_admin", "admin"].includes(me?.role)) return;
    const rows = await api("promotion_admin_list");
    setPromotionAdminRows(rows || []);
  }, [api, initData, me?.role]);

  // ── 6. Администрирование рекламных размещений ───────────────────────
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
        id: row.id,
        adjust_days: Number(adjustDays),
        forever: Boolean(forever),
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

  const loadAdmin = useCallback(async () => {
    if (!initData || !STAFF.includes(me?.role)) return;
    const [q, s, support] = await Promise.all([api('queue'), api('stats'), api('support_admin_list')]);
    const all = canManage ? await api('admin_list', { deleted: false }) : [];
    setQueue(q || []); setStats(s || null); setAdminItems(all || []);
    setSupportAdminTickets(support || []);
    setSupportAdminUnread((support || []).some(ticket => ticket.unread_for_staff));
    if (["master_admin", "admin"].includes(me?.role)) await loadPromotionAdmin().catch(() => {});
  }, [api, initData, me?.role, canManage, loadPromotionAdmin]);

  const loadSupportTickets = useCallback(async () => {
    if (!initData) return;
    setSupportLoading(true);
    try { const tickets = await api('support_list') || []; setSupportTickets(tickets); setSupportUnread(tickets.some(ticket => ticket.unread_for_user)); }
    finally { setSupportLoading(false); }
  }, [api, initData]);

  // ── 7. Техническая поддержка ────────────────────────────────────────
  const supportActions = useSupportActions({
    api,
    notify,
    initData,
    isStaff,
    loadSupportTickets,
    loadAdmin,
    state: supportState,
  });
  const {
    openSupportTicket,
    openAdminSupportTicket,
    createSupportTicket,
    replySupportTicket,
    replyAdminSupportTicket,
    setAdminSupportStatus,
  } = supportActions;

  const loadStaff = useCallback(async () => {
    if (!initData || me?.role !== 'master_admin') return;
    setStaffLoading(true);
    try { setStaffMembers(await api('staff_list') || []); }
    finally { setStaffLoading(false); }
  }, [api, initData, me?.role]);

  // ── 8. Управление ролями и сотрудниками ─────────────────────────────
  const searchStaff = async () => {
    if (!staffQuery.trim()) return notify('Введи Telegram ID или username.');
    setStaffLoading(true);
    setStaffResult(null);
    try { setStaffResult(await api('staff_search', { query: staffQuery.trim() })); }
    catch (err) { notify(err.message); }
    finally { setStaffLoading(false); }
  };

  const changeStaffRole = async (person, role) => {
    const label = role === 'admin' ? 'администратором' : role === 'moderator' ? 'модератором' : 'обычным пользователем';
    if (!window.confirm(`Изменить роль пользователя ${person.name || person.username || person.tid} на «${label}»?`)) return;
    setStaffSaving(true);
    try {
      await api('staff_set_role', { target_tid: person.tid, role });
      const updated = { ...person, role };
      setStaffResult(updated);
      await loadStaff();
      await loadMe();
      notify(role === 'user' ? 'Права пользователя сняты' : 'Роль успешно назначена');
    } catch (err) { notify(err.message); }
    finally { setStaffSaving(false); }
  };

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    let timeoutId;
    try {
      await Promise.race([
        (async () => {
          if (!initData) {
            setSubscription({ subscribed: false, reason: 'telegram' });
            setMe(null);
            return;
          }
          const access = await api('check_subscription');
          setSubscription(access || { subscribed: false });
          if (!access?.subscribed) {
            setMe(null);
            return;
          }
          await loadPublic();
          await loadMe();
          await loadPromotions();
        })(),
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('Сервер не ответил за 15 секунд. Проверь интернет и нажми «Повторить».'));
          }, 15000);
        })
      ]);
    } catch (err) {
      setSubscription({ subscribed: false, reason: 'error' });
      setError(err.message || 'Не удалось проверить подписку');
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, loadPublic, loadMe, loadPromotions, initData]);

  useEffect(() => {
    try { tg?.ready?.(); tg?.expand?.(); tg?.setHeaderColor?.('#111318'); tg?.setBackgroundColor?.('#111318'); } catch {}
    refresh();
  }, []);

  // Handle Android system Back (gesture or navigation button) inside Bendor-X first.
  useEffect(() => {
    if (!window.history.state?.bendorxBack) {
      window.history.pushState({ ...(window.history.state || {}), bendorxBack: true }, '');
    }
    // ── 9. История браузера, обновление и синхронизация ─────────────────
  const onPopState = () => {
      if (canHandleAppBack) {
        handleAppBack();
        window.history.pushState({ ...(window.history.state || {}), bendorxBack: true }, '');
        return;
      }

      // First Back while scrolled returns to the top. At the top, arm Telegram exit confirmation.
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
      // Second Back with Telegram's BackButton hidden is intentionally allowed to close the Mini App.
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

  useEffect(() => {
    if (!initData) return;
    const refreshVisiblePromotion = () => {
      if (document.visibilityState === 'visible') loadPromotions().catch(() => {});
    };
    const timer = window.setInterval(refreshVisiblePromotion, 15000);
    window.addEventListener('focus', refreshVisiblePromotion);
    document.addEventListener('visibilitychange', refreshVisiblePromotion);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshVisiblePromotion);
      document.removeEventListener('visibilitychange', refreshVisiblePromotion);
    };
  }, [initData, loadPromotions]);

  // Prevent Telegram Mini App from treating modal scroll gestures as app-dismiss swipes.
  useEffect(() => {
    if (!details) return;
    try { tg?.disableVerticalSwipes?.(); } catch {}
    return () => {
      try { tg?.enableVerticalSwipes?.(); } catch {}
    };
  }, [Boolean(details)]);

  // Close the community details card whenever the user navigates to another section.
  useEffect(() => {
    setDetails(null);
  }, [tab]);

  useEffect(() => {
    if (me && isStaff) loadAdmin().catch((err) => notify(err.message));
    if (me?.role === 'master_admin' && tab === 'admin') loadStaff().catch((err) => notify(err.message));
  }, [me?.role, tab]);

  useEffect(() => {
    if (tab === 'rating') loadLeaderboard().catch((err) => notify(err.message));
    if (tab === 'support') loadSupportTickets().catch((err) => notify(err.message));
  }, [tab, loadLeaderboard, loadSupportTickets, notify]);

  // ── 10. Действия пользователя и работа с сообществами ────────────────
  const reloadEverything = async () => {
    await loadPublic();
    if (initData) await loadMe();
    if (isStaff) await loadAdmin();
  };

  const { changeVote, changeFavorite, openCommunity } = useCommunityActions({
    api,
    initData,
    votedIds,
    favoriteIds,
    setMe,
    setVoteNoticeIds,
    setDetails,
    notify,
    reloadEverything,
    loadMe,
  });

  const openExternalSite = (url) => {
    const value = String(url || '').trim();
    if (!/^https:\/\//i.test(value)) return notify('Ссылка на сайт недоступна или некорректна.');
    if (tg?.openLink) tg.openLink(value);
    else window.open(value, '_blank', 'noopener,noreferrer');
  };

  // ── 11. Административные операции над сообществами ──────────────────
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
      kind: item.kind === 'channel' ? 'channel' : 'group',
      category_ids: (item.category_ids || (item.category_id ? [item.category_id] : [])).map(Number),
      avatar_path: item.avatar_path || ''
    });
    setEditImageFile(null);
    setEditImagePreview('');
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

  const openEditPublication = async (item) => {
    try {
      const detail = await api('community_edit_detail', { id: item.id });
      setEditingPublication(detail);
      setEditDraft({
        title: detail.title || '',
        description: detail.description || '',
        website_url: detail.website_url || '',
        kind: detail.kind || 'channel',
        category_ids: (detail.category_ids || []).map(Number),
        avatar_path: detail.avatar_path || ''
      });
      setEditImageFile(null);
      setEditImagePreview('');
    } catch (err) {
      notify(err.message || 'Не удалось открыть редактор профиля');
    }
  };

  const uploadEditAvatar = async () => {
    if (!editImageFile) return editDraft?.avatar_path || '';
    if (!supabase) throw new Error('Supabase не настроен');
    if (editImageFile.size > 8 * 1024 * 1024) throw new Error('Изображение должно быть меньше 8 МБ');
    const normalized = await new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(editImageFile);
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Не удалось обработать изображение')), 'image/jpeg', 0.86);
      };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось прочитать изображение')); };
      image.src = url;
    });
    const signed = await api('upload_url');
    const { error: uploadError } = await supabase.storage.from('community-media').uploadToSignedUrl(
      signed.path, signed.token, normalized, { contentType: 'image/jpeg' }
    );
    if (uploadError) throw new Error('Не удалось загрузить изображение: ' + uploadError.message);
    return signed.path;
  };

  const submitCommunityEdit = async (event) => {
    event.preventDefault();
    if (!editingPublication || !editDraft) return;
    if (editDraft.title.trim().length < 2) return notify('Название должно содержать минимум 2 символа.');
    if (editDraft.description.trim().length > 500) return notify('Описание слишком длинное.');
    if (!editDraft.category_ids.length || editDraft.category_ids.length > 3) return notify('Выбери от 1 до 3 категорий.');
    setEditSubmitting(true);
    try {
      const avatarPath = await uploadEditAvatar();
      if (editingPublication.is_admin_edit) {
        if (adminEditReason.trim().length < 3) return notify('Укажи причину административного изменения (минимум 3 символа).');
        await api('admin_edit_community', {
          id: editingPublication.id,
          title: editDraft.title.trim(),
          description: editDraft.description.trim(),
          website_url: editDraft.website_url.trim(),
          kind: editDraft.kind,
          categories: editDraft.category_ids,
          avatar_path: avatarPath,
          reason: adminEditReason.trim()
        });
      } else {
        await api('submit_edit', {
          id: editingPublication.id,
          title: editDraft.title.trim(),
          description: editDraft.description.trim(),
          website_url: editDraft.website_url.trim(),
          kind: editDraft.kind,
          categories: editDraft.category_ids,
          avatar_path: avatarPath
        });
      }
      setEditingPublication(null);
      setEditDraft(null);
      setEditImageFile(null);
      setEditImagePreview('');
      await reloadEverything();
      if (selectedPublication?.id === editingPublication.id) {
        setSelectedPublication((current) => current ? { ...current, edit_status: 'pending' } : current);
      }
      if (editingPublication.is_admin_edit) {
        setAdminEditReason('');
        setDetails(null);
        notify('Профиль сообщества обновлён. Отчёт отправлен в админскую группу.');
      } else {
        notify('Изменения отправлены на модерацию. Текущий профиль пока остаётся опубликованным.');
      }
    } catch (err) {
      notify(err.message || 'Не удалось отправить изменения');
    } finally {
      setEditSubmitting(false);
    }
  };

  // ── 12. Интеграция с Telegram и публикации ──────────────────────────
  const openTelegram = (target) => {
    const value = String(target || '').trim();
    if (!value) return notify('У сообщества нет доступной ссылки Telegram.');
    const link = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\//i.test(value)
      ? (/^https?:\/\//i.test(value) ? value : 'https://' + value.replace(/^\/\//, ''))
      : telegramLink(value);
    if (tg?.openTelegramLink) tg.openTelegramLink(link);
    else window.open(link, '_blank', 'noopener,noreferrer');
  };

  const openCommunityTelegram = async (item) => {
    const target = item?.link || item?.username;
    if (!target) return notify('У сообщества нет доступной ссылки Telegram.');
    try { if (initData) await api('click', { id: item.id }); } catch {}
    openTelegram(target);
  };

  const openTelegramUser = (username, userId) => {
    if (username) {
      openTelegram(username);
      return;
    }
    if (userId) {
      window.location.href = `tg://user?id=${encodeURIComponent(String(userId))}`;
      return;
    }
    notify('У отправителя нет доступной ссылки на Telegram-профиль.');
  };

  const uploadAvatar = async () => {
    if (!imageFile) return '';
    if (!supabase) throw new Error('Supabase не настроен');
    if (imageFile.size > 8 * 1024 * 1024) throw new Error('Изображение должно быть меньше 8 МБ');
    const normalized = await new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(imageFile);
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Не удалось обработать изображение')), 'image/jpeg', 0.86);
      };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось прочитать изображение')); };
      image.src = url;
    });
    const signed = await api('upload_url');
    const { error: uploadError } = await supabase.storage.from('community-media').uploadToSignedUrl(
      signed.path, signed.token, normalized, { contentType: 'image/jpeg' }
    );
    if (uploadError) throw new Error(`Не удалось загрузить изображение: ${uploadError.message}`);
    return signed.path;
  };

  const loadConnectedCommunities = async () => {
    setConnectedCommunitiesLoading(true);
    setConnectedCommunitiesOpen(true);
    try {
      const items = await api('my_connected_communities');
      setConnectedCommunities(Array.isArray(items) ? items : []);
    } catch (err) {
      notify(err.message || 'Не удалось загрузить список сообществ.');
      setConnectedCommunities([]);
    } finally {
      setConnectedCommunitiesLoading(false);
    }
  };

  const selectConnectedCommunity = (item) => {
    if (item?.status !== 'ready') return;
    const isPrivate = !item.username;
    setPrivateCommunityChatId(isPrivate ? String(item.chat_id || '') : '');
    setConnectedCommunityChatId(String(item.chat_id || ''));
    telegramPreviewRequestRef.current += 1;
    setFetchingTelegramInfo(false);
    setTelegramInfoLoaded(false);
    setTelegramAvatarLoaded(false);
    setImageFile(null);
    setImagePreview('');
    setAdd(current => ({
      ...current,
      link: item.username ? 'https://t.me/' + item.username : (item.invite_link || ''),
      title: item.title || current.title,
      description: item.description || '',
      kind: item.kind === 'channel' ? 'channel' : 'group',
    }));
    setConnectedCommunitiesOpen(false);
    notify(isPrivate
      ? (item.invite_link ? 'Группа выбрана. Ссылка-приглашение загружена из Telegram.' : 'Группа выбрана. Вставь её пригласительную ссылку.')
      : 'Сообщество выбрано. Данные Telegram загрузятся автоматически.');
  };

  const fetchTelegramInfo = async (rawLink = add.link) => {
    const username = parseTelegramLink(rawLink);
    if (!username) return notify('Сначала введи корректную публичную ссылку t.me или @username.');
    const requestId = ++telegramPreviewRequestRef.current;
    setFetchingTelegramInfo(true);
    setTelegramInfoLoaded(false);
    setTelegramAvatarLoaded(false);
    try {
      const info = await api('telegram_preview', { username });
      if (requestId !== telegramPreviewRequestRef.current) return;
      setAdd(current => ({
        ...current,
        title: info.title || current.title,
        description: info.description || current.description,
        kind: info.kind || current.kind,
        link: current.link
      }));
      if (info.avatar_data) {
        const imageBlob = await (await fetch(info.avatar_data)).blob();
        if (requestId !== telegramPreviewRequestRef.current) return;
        const file = new File([imageBlob], 'telegram-avatar.jpg', { type: imageBlob.type || 'image/jpeg' });
        setImageFile(file);
        setImagePreview(info.avatar_data);
        setTelegramAvatarLoaded(true);
      }
      setTelegramInfoLoaded(true);
      notify(info.avatar_data ? 'Данные и фотография загружены. Можешь всё отредактировать.' : 'Данные загружены. Фотографию можно добавить вручную.');
    } catch (err) {
      if (requestId === telegramPreviewRequestRef.current) notify(err.message || 'Не удалось получить информацию из Telegram.');
    } finally {
      if (requestId === telegramPreviewRequestRef.current) setFetchingTelegramInfo(false);
    }
  };

  useEffect(() => {
    const username = parseTelegramLink(add.link);
    if (!username) return undefined;
    const timer = window.setTimeout(() => {
      fetchTelegramInfo(add.link);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [add.link]);

  const submitCommunity = async (event) => {
    event.preventDefault();
    const username = parseTelegramLink(add.link);
    const isPrivateInvite = !username && Boolean(privateCommunityChatId) && /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/(?:\+[a-zA-Z0-9_-]+|joinchat\/[a-zA-Z0-9_-]+)\/?$/i.test(String(add.link || '').trim());
    if (!username && !isPrivateInvite) return notify(privateCommunityChatId ? 'Вставь действующую пригласительную ссылку t.me/+… для закрытой группы.' : 'Укажи корректную публичную ссылку t.me или @username.');
    const submitUsername = username || ('priv_' + String(privateCommunityChatId).replace(/\D/g, '').slice(-20));
    if (add.title.trim().length < 2) return notify('Название должно содержать минимум 2 символа.');
    if (!add.category_ids.length || add.category_ids.length > 3) return notify('Выбери от 1 до 3 категорий.');
    if (add.description.trim().length > 500) return notify('Описание слишком длинное.');
    setSubmitting(true);
    try {
      const avatar = await uploadAvatar();
      const submission = await api('submit', {
        username: submitUsername, link: add.link.trim(), website_url: add.website_url.trim(), private_chat_id: isPrivateInvite ? privateCommunityChatId : null, connected_chat_id: connectedCommunityChatId || (isPrivateInvite ? privateCommunityChatId : null), title: add.title.trim(), description: add.description.trim(),
        categories: add.category_ids.map(Number), kind: add.kind, card_theme: add.card_theme, card_emoji: null,
        tags: add.tags.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 5).join(','), avatar
      });
      setAdd({ title: '', link: '', website_url: '', description: '', category_ids: [], kind: 'channel', tags: '', card_theme: 'violet', card_emoji: null });
      setPrivateCommunityChatId('');
      setConnectedCommunityChatId('');
      setAddCategoriesOpen(false);
      setImageFile(null); setImagePreview(''); setTelegramInfoLoaded(false); setTelegramAvatarLoaded(false);
      await reloadEverything(); setTab('profile-publications');
      const ownerVerificationNotice = submission?.owner_verified
        ? ' Владелец автоматически подтверждён через Telegram.'
        : connectedCommunityChatId
          ? ' Telegram не подтвердил ссылку сообщества, поэтому отметка владельца осталась выключена.'
          : '';
      if (submission?.status === 'approved') {
        setPromoPostCommunity({ id: submission.id, title: add.title.trim() });
        setPromoPostChats([]);
        setPromoPostChatId('');
        setPromoPostText('');
        setPromoPostResult(null);
        setPromoPostStep('intro');
        setPromoPostOpen(true);
        notify('Сообщество опубликовано. Можно сразу рассказать о нём подписчикам!' + ownerVerificationNotice);
      } else {
        notify('Заявка отправлена на модерацию. Создать рекламный пост можно будет после публикации сообщества.' + ownerVerificationNotice);
      }
    } catch (err) { notify(err.message); }
    finally { setSubmitting(false); }
  };

  const openPromoPostForCommunity = (community) => {
    if (!community?.id) return;
    setPromoPostCommunity({ id: community.id, title: community.title || 'наше сообщество' });
    setPromoPostChats([]);
    setPromoPostChatId('');
    setPromoPostText('');
    setPromoPostResult(null);
    setPromoPostStep('intro');
    setPromoPostOpen(true);
  };

  const startPromoPost = async () => {
    if (!promoPostCommunity) return;
    setPromoPostLoading(true);
    setPromoPostStep('select');
    try {
      const chats = await api('my_connected_communities');
      const available = Array.isArray(chats) ? chats : [];
      setPromoPostChats(available);
      if (!available.length) notify('Не нашёл подключённых групп или каналов, где ты администратор и бот может публиковать сообщения.');
    } catch (err) {
      notify(err.message || 'Не удалось загрузить список Telegram-сообществ.');
    } finally {
      setPromoPostLoading(false);
    }
  };

  const choosePromoPostChat = (chat) => {
    setPromoPostChatId(String(chat.chat_id));
    setPromoPostText(`📣 Наше сообщество теперь в каталоге Bendor-X!\n\n«${promoPostCommunity?.title || 'Наше сообщество'}» опубликовано на Bendor-X — платформе, где можно находить интересные сообщества в Telegram.\n\nПоддержи нас: открой каталог Bendor-X, найди наше сообщество и проголосуй за него. Твой голос поможет нам подняться в рейтинге и стать заметнее для новых участников! 🚀`);
    setPromoPostStep('preview');
  };

  const publishPromoPost = async () => {
    if (!promoPostCommunity?.id || !promoPostChatId || !promoPostText.trim()) return;
    setPromoPostPublishing(true);
    try {
      const result = await api('publish_promo_post', {
        community_id: Number(promoPostCommunity.id),
        chat_id: promoPostChatId,
        text: promoPostText.trim(),
      });
      setPromoPostResult(result || {});
      setPromoPostStep('done');
    } catch (err) {
      notify(err.message || 'Не удалось опубликовать пост.');
    } finally {
      setPromoPostPublishing(false);
    }
  };

  // ── 13. Модерация, жалобы и действия над публикациями ───────────────
  const moderate = async (item, status, reason = '') => {
    try {
      await api('moderate', { id: item.id, status, reason });
      setRejecting(null); setRejectReason(''); setSelectedQueueItem(null);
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

  const { filteredAdminItems, adminCommunityCounts } = useAdminCommunityData(adminItems, adminCommunityTab, adminCommunityQuery);

  const homeCommunities = useMemo(() => [...communities].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0)), [communities]);
  const activePromotedCommunities = useMemo(() => (activePromotions || []).map((promotion) => {
    if (promotion.community) {
      return { ...promotion.community, promotion_id: promotion.id, slot_number: promotion.slot_number, votes: 0, growth: 0, promotion: true };
    }
    if (promotion.channel_title) {
      return {
        id: `promotion-${promotion.id}`,
        promotion_id: promotion.id,
        slot_number: promotion.slot_number,
        title: promotion.channel_title,
        username: promotion.channel_username,
        link: promotion.channel_link,
        description: promotion.channel_description || '',
        kind: promotion.channel_kind || 'channel',
        avatar_path: promotion.channel_avatar_path || '',
        votes: 0,
        growth: 0,
        category: 'Telegram-канал',
        card_theme: 'default',
        is_external_promotion: true,
      };
    }
    return null;
  }).filter(Boolean).sort((a, b) => Number(a.slot_number || 99) - Number(b.slot_number || 99)), [activePromotions]);
  const promotionSlides = useMemo(() => {
    const slides = activePromotedCommunities.slice(0, 5);
    // ── 14. Производные данные и представление каталога ─────────────────
  const paidPromotionCount = (activePromotions || []).filter((promotion) => Number(promotion.stars_amount || 0) > 0).length;
    // Кнопка размещения доступна, пока не заняты все пять платных мест.
    // Админский баннер не должен скрывать CTA, даже если вместе с ним уже пять карточек.
    if (paidPromotionCount < 5) slides.push({ id: 'promotion-ad-placeholder', isAdPlaceholder: true });
    return slides;
  }, [activePromotedCommunities, activePromotions]);
  const filtered = communities;
  const filteredCategories = categories;
  const surpriseCommunities = useMemo(() => communities.filter((item) => Boolean(item.username || parseTelegramLink(item.link) || isTelegramDestination(item.link))), [communities]);
  useEffect(() => {
    if (surpriseState.phase !== 'spinning' || !surpriseState.item) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const viewport = surpriseWindowRef.current;
      const winner = surpriseWinnerRef.current;
      if (!viewport || !winner) return;
      const viewportRect = viewport.getBoundingClientRect();
      const winnerRect = winner.getBoundingClientRect();
      const stopOffset = winnerRect.left + winnerRect.width / 2 - viewportRect.left - viewportRect.width / 2;
      setSurpriseState((current) => current.phase === 'spinning' ? { ...current, animate: true, stopOffset } : current);
    });
    const reveal = window.setTimeout(() => {
      setSurpriseState((current) => current.phase === 'spinning' ? { ...current, phase: 'revealed', animate: true } : current);
    }, 4500);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(reveal); };
  }, [surpriseState.phase, surpriseState.item]);
  useEffect(() => {
    if (surpriseState.phase !== 'revealed' || !surpriseState.item) return undefined;
    const timer = window.setTimeout(() => {
      const item = surpriseState.track?.[surpriseState.winnerIndex] || surpriseState.item;
      const telegramTarget = (isTelegramDestination(item?.link) ? item.link : parseTelegramLink(item?.link)) || item?.username;
      if (initData && item?.id) api('click', { id: item.id }).catch(() => {});
      if (telegramTarget) {
        const value = String(telegramTarget).trim();
        const lowerValue = value.toLowerCase();
        const isTelegramUrl = lowerValue.startsWith('t.me/') || lowerValue.startsWith('telegram.me/') || lowerValue.startsWith('www.t.me/') || lowerValue.startsWith('www.telegram.me/');
        const link = value.startsWith('https://') || value.startsWith('http://') ? value
          : value.startsWith('//') ? 'https:' + value
          : isTelegramUrl ? 'https://' + value
          : telegramLink(value);
        if (tg?.openTelegramLink) {
          try { tg.openTelegramLink(link); }
          catch {
            if (surprisePopupRef.current && !surprisePopupRef.current.closed) surprisePopupRef.current.location.replace(link);
            else window.location.href = link;
          }
        } else if (surprisePopupRef.current && !surprisePopupRef.current.closed) {
          surprisePopupRef.current.location.replace(link);
        } else {
          window.location.href = link;
        }
      } else {
        if (surprisePopupRef.current && !surprisePopupRef.current.closed) surprisePopupRef.current.close();
        notify('У выбранного сообщества нет доступной ссылки Telegram.');
      }
      surprisePopupRef.current = null;
      setSurpriseState({ phase: 'idle', item: null, preview: null });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [surpriseState.phase, surpriseState.item, initData]);
  const {
    favCommunities,
    votedCommunities,
    myCommunities,
    categoryLabel,
    categoryNames,
    categoryCountLabel,
    avatarUrl,
  } = useCommunityPresentation({
    categories,
    communities,
    media,
    me,
    favoriteIds,
    votedIds,
    storageUrl: CFG.url,
  });

  const communityCardProps = { avatarUrl, categoryNames, openCommunity, openTelegram, changeVote, voteNoticeIds, votedIds };
  // ── 15. Общие компоненты и подготовка экранов ────────────────────────
  const PageHeader = (props) => <PageHeaderComponent {...props} tab={tab} setTab={setTab} />;

  const nav = [
    ['home', Home, 'Главная'], ['catalog', List, 'Категории'], ['add', Plus, 'Добавить'], ['rating', Trophy, 'Рейтинг'], ['profile', Users, 'Профиль']
  ];

  // ── 16. Сценарий «Удиви меня» ───────────────────────────────────────
  const startSurprise = () => {
    if (surpriseState.phase !== 'idle') return;
    if (!surpriseCommunities.length) return notify('Пока нет сообществ с доступной ссылкой Telegram.');
    if (!tg?.openTelegramLink) {
      try { surprisePopupRef.current = window.open('about:blank', '_blank'); }
      catch { surprisePopupRef.current = null; }
    }
    const winner = surpriseCommunities[Math.floor(Math.random() * surpriseCommunities.length)];
    const winnerIndex = 35;
    const track = Array.from({ length: 42 }, () => surpriseCommunities[Math.floor(Math.random() * surpriseCommunities.length)]);
    track[winnerIndex] = winner;
    setSurpriseState({ phase: 'spinning', item: winner, track, winnerIndex, animate: false, stopOffset: 0 });
  };

  // ── 17. Страницы приложения ─────────────────────────────────────────
  const renderHome = () => (
    <HomePage
      promotionSlides={promotionSlides}
      renderCommunityCard={(item) => <CommunityCard {...communityCardProps} item={item} featured />}
      onOpenPromotion={() => setPromotionOpen(true)}
      surpriseState={surpriseState}
      startSurprise={startSurprise}
      surpriseWindowRef={surpriseWindowRef}
      surpriseWinnerRef={surpriseWinnerRef}
      avatarUrl={avatarUrl}
      query={query}
      onClearSearch={() => {
        setQuery('');
        loadPublic({ query: '', category: 'all', sort: 'top' }).catch(err => notify(err.message));
      }}
      homeCommunities={homeCommunities}
      communityCardProps={communityCardProps}
    />
  );

  const selectCatalogCategory = (nextCategory) => {
    setCategory(nextCategory);
    loadPublic({ query, category: nextCategory, sort: 'top' }).catch(err => notify(err.message));
    window.requestAnimationFrame(() => {
      document.getElementById('catalog-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const renderCatalog = () => (
    <CatalogPage
      PageHeader={PageHeader}
      categories={categories}
      categoryCountLabel={categoryCountLabel}
      category={category}
      onSelectCategory={selectCatalogCategory}
      filteredCategories={filteredCategories}
      categoryLabel={categoryLabel}
      query={query}
      onQueryChange={setQuery}
      onSearchSubmit={(nextQuery) => loadPublic({ query: nextQuery, category, sort: 'top' }).catch(err => notify(err.message))}
      onSearchClick={() => loadPublic({ query, category, sort: 'top' }).catch(err => notify(err.message))}
      filtered={filtered}
      communityCardProps={communityCardProps}
    />
  );

  // Экран добавления сообщества.
  const renderAdd = () => (
    <AddCommunityPage
      PageHeader={PageHeader}
      initData={initData}
      add={add}
      setAdd={setAdd}
      categories={categories}
      addCategoriesOpen={addCategoriesOpen}
      setAddCategoriesOpen={setAddCategoriesOpen}
      connectedCommunities={connectedCommunities}
      connectedCommunitiesOpen={connectedCommunitiesOpen}
      setConnectedCommunitiesOpen={setConnectedCommunitiesOpen}
      connectedCommunitiesLoading={connectedCommunitiesLoading}
      loadConnectedCommunities={loadConnectedCommunities}
      selectConnectedCommunity={selectConnectedCommunity}
      privateCommunityChatId={privateCommunityChatId}
      setConnectedCommunityChatId={setConnectedCommunityChatId}
      fetchingTelegramInfo={fetchingTelegramInfo}
      setFetchingTelegramInfo={setFetchingTelegramInfo}
      telegramInfoLoaded={telegramInfoLoaded}
      setTelegramInfoLoaded={setTelegramInfoLoaded}
      telegramAvatarLoaded={telegramAvatarLoaded}
      setTelegramAvatarLoaded={setTelegramAvatarLoaded}
      telegramPreviewRequestRef={telegramPreviewRequestRef}
      fetchTelegramInfo={fetchTelegramInfo}
      parseTelegramLink={parseTelegramLink}
      imagePreview={imagePreview}
      setImageFile={setImageFile}
      setImagePreview={setImagePreview}
      submitting={submitting}
      submitCommunity={submitCommunity}
      fmt={fmt}
    />
  );

  const renderRating = () => (
    <RatingPage
      PageHeader={PageHeader}
      leaderboardMetric={leaderboardMetric}
      setLeaderboardMetric={setLeaderboardMetric}
      leaderboardPeriod={leaderboardPeriod}
      setLeaderboardPeriod={setLeaderboardPeriod}
      leaderboardLoading={leaderboardLoading}
      leaderboard={leaderboard}
      openCommunity={openCommunity}
      avatarUrl={avatarUrl}
      categoryNames={categoryNames}
    />
  );

  const renderProfilePage = (mode = 'main') => (
    <ProfilePage
      mode={mode}
      PageHeader={PageHeader}
      initData={initData}
      telegramUser={telegramUser}
      me={me}
      myCommunities={myCommunities}
      votedCommunities={votedCommunities}
      favCommunities={favCommunities}
      supportUnread={supportUnread}
      unreadNoteCount={unreadNoteCount}
      isStaff={isStaff}
      setTab={setTab}
      onOpenSupport={() => {
        setSupportSelectedTicketId(null);
        setSupportCreateOpen(false);
        setTab('support');
      }}
      onOpenNotifications={() => setTab('notifications')}
      onOpenAdmin={() => {
        setTab('admin');
        loadAdmin().catch((error) => notify(error.message));
      }}
      onOpenPublication={openPublication}
      communityCardProps={communityCardProps}
    />
  );

  const renderPublicationDetail = () => (
    <PublicationAnalyticsPage
      selectedPublication={selectedPublication}
      publicationStats={publicationStats}
      publicationStatsLoading={publicationStatsLoading}
      initData={initData}
      avatarUrl={avatarUrl}
      setTab={setTab}
      openTelegram={openTelegram}
      openPromoPostForCommunity={openPromoPostForCommunity}
      openEditPublication={openEditPublication}
    />
  );

  // Уведомления, поддержка и административные экраны.
  const deleteAllNotes = async () => {
    if (!window.confirm('Удалить все уведомления?')) return;
    setNotesDeleting(true);
    try {
      const count = await api('notes_delete_all');
      await loadMe();
      notify(count ? `Удалено уведомлений: ${count}` : 'Уведомлений нет.');
    } catch (err) {
      notify(err.message || 'Не удалось удалить уведомления.');
    } finally {
      setNotesDeleting(false);
    }
  };

  const renderNotifications = () => (
    <NotificationsPage
      PageHeader={PageHeader}
      initData={initData}
      unreadNotes={unreadNotes}
      notesDeleting={notesDeleting}
      deleteAllNotes={deleteAllNotes}
    />
  );

  const supportStatusLabel = (status) => ({
    open: 'Ожидает ответа', in_progress: 'В работе', waiting_user: 'Нужен ваш ответ',
    resolved: 'Решено', closed: 'Закрыто',
  }[status] || 'Открыто');
  const supportCategoryLabel = (category) => ({
    account: 'Аккаунт и вход', community: 'Сообщества и публикации',
    payments: 'Оплата и продвижение', technical: 'Техническая проблема', other: 'Другое',
  }[category] || 'Другое');

  // Экран технической поддержки.
  const renderSupport = () => (
    <SupportPage
      PageHeader={PageHeader}
      initData={initData}
      supportState={supportState}
      supportActions={supportActions}
      supportStatusLabel={supportStatusLabel}
      supportCategoryLabel={supportCategoryLabel}
      loadSupportTickets={loadSupportTickets}
      notify={notify}
    />
  );

  // Панель управления платформой.
  const renderAdmin = () => <AdminPage {...{ PageHeader, tab, setTab, loadAdmin, notify, initData, isStaff, stats, fmt, setSupportAdminOpen, supportAdminUnread, me, promotionAdminRows, setPromotionAdminOpen, setPromotionAdminAddOpen, loadPromotionAdmin, promotionAdminOpen, promotionAdminAddOpen, promotionAdminCommunityQuery, setPromotionAdminCommunityQuery, adminItems, promotionAdminCommunityId, setPromotionAdminCommunityId, promotionAdminDuration, setPromotionAdminDuration, promotionAdminAllowReplacement, setPromotionAdminAllowReplacement, promotionAdminSaving, createAdminPromotion, promotionAdminSelected, openPromotionAdminDetail, avatarUrl, categoryNames, promotionAdminConfirm, promotionAdminConfirming, setPromotionAdminConfirm, confirmPromotionAdminAction, promotionAdminDayDelta, setPromotionAdminDayDelta, promotionAdminForeverDraft, setPromotionAdminForeverDraft, promotionAdminFiniteDays, setPromotionAdminFiniteDays, staffQuery, setStaffQuery, staffLoading, searchStaff, staffResult, staffSaving, changeStaffRole, staffMembers, loadStaff, queue, setReportReviewComment, setSelectedQueueItem, canModerate, moderateEdit, moderate, setRejecting, setRejectReason, canManage, adminCommunityCounts, adminCommunityTab, setAdminCommunityTab, adminCommunityQuery, setAdminCommunityQuery, filteredAdminItems, openAdminCommunity, adminFreeze, adminRestore, adminDelete, adminPurge }} />;

  const body = tab === 'home' ? renderHome() : tab === 'catalog' ? renderCatalog() : tab === 'add' ? renderAdd() : tab === 'rating' ? renderRating() : tab === 'notifications' ? renderNotifications() : tab === 'support' ? renderSupport() : tab === 'admin' ? renderAdmin() : tab === 'profile-publications' ? renderProfilePage('publications') : tab === 'publication-detail' ? renderPublicationDetail() : tab === 'profile-votes' ? renderProfilePage('votes') : tab === 'profile-favorites' ? renderProfilePage('favorites') : renderProfilePage();
  const appContent = subscription?.subscribed ? body : <SubscriptionGate onCheck={() => refresh(true)} checking={refreshing} reason={subscription?.reason} error={error} />;

  return (
    <div className="app-shell">
      <header className="topbar"><button className="brand" onClick={openHome} aria-label="Bendor-X — главная"><span className="brand-mark" aria-hidden="true"><b>B</b><i>X</i></span><span className="brand-name">Bendor<span className="brand-suffix"><span className="brand-hyphen">-</span><span className="brand-x">X</span></span><small>TELEGRAM DISCOVERY</small></span></button><div className="topbar-actions"><button className="icon-button" onClick={()=>setSearchOpen(!searchOpen)} aria-label="Поиск"><Search size={18}/></button></div></header>
      {searchOpen && <div className="global-search"><Search size={18}/><input autoFocus value={query} onChange={(e)=>setQuery(e.target.value)} onKeyDown={(e)=>{if(e.key==='Enter'){const value=e.currentTarget.value;setQuery(value);setTab('home');setCategory('all');setSort('top');loadPublic({query:value,category:'all',sort:'top'}).catch(err=>notify(err.message));setSearchOpen(false);}}} placeholder="Найти сообщество…"/><button onClick={()=>setSearchOpen(false)}><X size={17}/></button></div>}
      <main className="main-content">
        {error && <div className="error-banner"><span>{error}</span><button onClick={()=>refresh()}><RefreshCw size={15}/> Повторить</button></div>}
        {appContent}
        {(loading || !loaderAnimationDone) && <BootLoader />}
      </main>
      <nav className={`bottom-nav ${mobileMenu?'nav-open':''}`} style={{'--nav-index': Math.max(0, nav.findIndex(([id]) => tab === id || (id === 'profile' && (tab.startsWith('profile-') || tab === 'publication-detail' || tab === 'support'))))}} aria-label="Основная навигация"><span className="nav-active-indicator" aria-hidden="true"/>{nav.map(([id,Icon,label])=><button key={id} type="button" className={`nav-${id} ${(tab===id || (id==='profile' && (tab.startsWith('profile-') || tab==='publication-detail' || tab==='support')))?'active':''} ${id==='add'?'add-nav':''}`} aria-label={label} aria-current={(tab===id || (id==='profile' && (tab.startsWith('profile-') || tab==='publication-detail' || tab==='support')))?'page':undefined} onClick={()=>{setSelectedQueueItem(null);setReportActionItem(null);setCommunityAction(null);if(id==='home')openHome();else if(id==='catalog')openCategories();else if(id==='profile'){setTab('profile');}else setTab(id);setMobileMenu(false);}}><span className="nav-icon-wrap"><Icon className="nav-icon" size={id==='add'?22:id==='catalog'?20:19} strokeWidth={id==='catalog'?2.8:2}/></span><small>{label}</small></button>)}</nav>
      {tab === 'catalog' && showCatalogTopButton && <button type="button" className="catalog-scroll-top" aria-label="Вернуться к категориям" title="Наверх к категориям" onClick={() => document.querySelector('.categories-picker-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><ArrowUp size={21}/></button>}
      {toast && <div className="toast-message">{toast}</div>}
      {refreshing && <div className="refresh-indicator"><LoaderCircle className="spin" size={15}/> Обновляем данные</div>}
      <PromotionModals {...{ promoPostOpen, setPromoPostOpen, promoPostStep, promoPostCommunity, promoPostLoading, startPromoPost, promoPostChats, choosePromoPostChat, promoPostText, setPromoPostText, promoPostChatId, promoPostPublishing, publishPromoPost, promoPostResult, promotionOpen, setPromotionOpen, initData, promotionCommunityId, setPromotionCommunityId, myCommunities, promotionDuration, setPromotionDuration, promotionPurchasing, startPromotionPurchase }} />
      <CommunityEditModal {...{ editingPublication, editDraft, setEditingPublication, editSubmitting, submitCommunityEdit, adminEditReason, setAdminEditReason, categories, setEditDraft, notify, editImagePreview, avatarUrl, setEditImageFile, setEditImagePreview }} />
      <ModerationModals {...{ selectedQueueItem, setSelectedQueueItem, CFG, canModerate, reportReviewComment, setReportReviewComment, setReportActionItem, setReportActionChoice, setReportActionReason, openTelegram, openTelegramUser, categoryLabel, moderateEdit, moderate, setRejecting, setRejectReason, resolveCommunityReport, reportOpen, details, setReportOpen, reportSubmitting, reportMode, startOwnerCommunityRequest, setReportMode, REPORT_CATEGORIES, reportCategory, setReportCategory, reportReason, setReportReason, submitCommunityReport, rejecting, rejectReason, reportActionItem, reportActionChoice, reportActionReason, communityAction, communityActionSaving, setCommunityAction, communityActionReason, setCommunityActionReason, submitCommunityAction }} />
      {supportAdminOpen && <div className="modal-backdrop support-center-backdrop" onClick={()=>{setSupportAdminOpen(false);setSupportAdminSelectedId(null);setSupportAdminReplyDraft('');}}>
        <section className="support-center-modal" role="dialog" aria-modal="true" aria-label="Техподдержка" onClick={e=>e.stopPropagation()}>
          <button type="button" className="modal-close" onClick={()=>{setSupportAdminOpen(false);setSupportAdminSelectedId(null);setSupportAdminReplyDraft('');}} aria-label="Закрыть"><X size={18}/></button>
          <div className="support-center-heading"><div><span className="support-ticket-number">РАБОТА С ОБРАЩЕНИЯМИ</span><h2><Headset size={20}/> Техподдержка {supportAdminUnread && <i className="support-unread-dot"/>}</h2><p>Новые обращения остаются в рабочей очереди, решённые — в архиве.</p></div><button type="button" className="text-action" onClick={()=>loadAdmin().catch(err=>notify(err.message))}><RefreshCw size={14}/> Обновить</button></div>
          <div className="support-admin-tabs">
            <button type="button" className={supportAdminView==='active'?'active':''} onClick={()=>setSupportAdminView('active')}>Активные <span>{supportAdminTickets.filter(t=>!['resolved','closed'].includes(t.status)).length}</span></button>
            <button type="button" className={supportAdminView==='archive'?'active':''} onClick={()=>setSupportAdminView('archive')}>Архив <span>{supportAdminTickets.filter(t=>['resolved','closed'].includes(t.status)).length}</span></button>
          </div>
          {supportAdminTickets.filter(ticket=>supportAdminView==='archive'?['resolved','closed'].includes(ticket.status):!['resolved','closed'].includes(ticket.status)).length ? <div className="support-admin-list support-center-list">
            {supportAdminTickets.filter(ticket=>supportAdminView==='archive'?['resolved','closed'].includes(ticket.status):!['resolved','closed'].includes(ticket.status)).map(ticket=><button type="button" key={ticket.id} className="support-admin-row" onClick={()=>openAdminSupportTicket(ticket.id)}>
              <span><b>{ticket.subject}</b><small>№{ticket.id} · {ticket.user_name}{ticket.user_username?' · @'+ticket.user_username:''} · {new Date(ticket.updated_at||ticket.created_at).toLocaleDateString('ru-RU')}</small></span>
              <span className={'support-status support-status-'+ticket.status}>{supportStatusLabel(ticket.status)}</span><ChevronRight size={17}/>
            </button>)}
          </div> : <EmptyState text={supportAdminView==='archive'?'В архиве пока нет обращений.':'Активных обращений нет.'}/>}
        </section>
      </div>}
      {supportAdminOpen && supportAdminSelectedId && supportAdminTickets.filter(ticket=>Number(ticket.id)===Number(supportAdminSelectedId)).map(ticket=><div className="modal-backdrop support-ticket-modal-backdrop" key={ticket.id} onClick={()=>{setSupportAdminSelectedId(null);setSupportAdminReplyDraft('');}}>
        <section className="detail-modal support-ticket-dialog" role="dialog" aria-modal="true" aria-label={'Обращение '+ticket.id} onClick={e=>e.stopPropagation()}>
          <button type="button" className="modal-close" onClick={()=>{setSupportAdminSelectedId(null);setSupportAdminReplyDraft('');}} aria-label="Закрыть"><X size={18}/></button>
          <div className="support-admin-detail-head"><div><span className="support-ticket-number">ОБРАЩЕНИЕ №{ticket.id}</span><h2>{ticket.subject}</h2><small>{ticket.user_name}{ticket.user_username?' · @'+ticket.user_username:''} · {supportCategoryLabel(ticket.category)}</small></div><span className={'support-status support-status-'+ticket.status}>{supportStatusLabel(ticket.status)}</span></div>
          <div className="support-conversation support-admin-conversation">{(ticket.messages||[]).map(message=><article className={'support-message '+(message.sender_role==='staff'?'support-message-staff':'support-message-user')} key={message.id}><div className="support-message-meta"><b>{message.sender_role==='staff'?'Техподдержка':ticket.user_name}</b><time>{new Date(message.created_at).toLocaleString('ru-RU')}</time></div><p>{message.body}</p></article>)}</div>
          {canManage ? <>
            <form className="support-reply-form" onSubmit={replyAdminSupportTicket}><textarea rows={3} maxLength={4000} value={supportAdminReplyDraft} onChange={e=>setSupportAdminReplyDraft(e.target.value)} placeholder="Ответ пользователю…"/><div><small>{supportAdminReplyDraft.length}/4000</small><button className="primary-button" type="submit" disabled={supportAdminSending||supportAdminReplyDraft.trim().length<2}>{supportAdminSending?<LoaderCircle className="spin" size={15}/>:<Send size={15}/>} Ответить</button></div></form>
            <div className="support-admin-actions">{['resolved','closed'].includes(ticket.status) ? <button className="approve-button" onClick={()=>setAdminSupportStatus(ticket.id,'in_progress')}><RefreshCw size={15}/> Вернуть в работу</button> : <><button className="secondary-button" onClick={()=>setAdminSupportStatus(ticket.id,'in_progress')}>В работу</button><button className="approve-button" onClick={()=>setAdminSupportStatus(ticket.id,'resolved')}><Check size={15}/> Решено</button></>}</div>
          </> : <small className="staff-footnote">Просмотр обращений доступен в режиме чтения.</small>}
        </section>
      </div>)}
      <footer className="footer-note">Bendor-X · Каталог Telegram-сообществ</footer>
    </div>
  );
}
