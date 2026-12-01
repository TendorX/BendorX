import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Activity, ArrowLeft, ArrowRight, ArrowUp, Bell, Bookmark, Check, Headset, Flag,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Crown, ExternalLink, Eye, FileText,
  Filter, Flame, Grid2X2, Heart, Home, ImagePlus, LayoutDashboard, LoaderCircle,
  LogIn, List, Menu, MessageCircle, Plus, RefreshCw, Search, Send, ShieldCheck,
  SlidersHorizontal, Sparkles, Dices, Star, ThumbsUp, Trash2, Trophy, Users, X, Pencil, CircleAlert
} from 'lucide-react';

const CFG = window.CFG || {};
const supabase = CFG.url && CFG.anon ? createClient(CFG.url, CFG.anon, {
  auth: { persistSession: false, autoRefreshToken: false }
}) : null;
const tg = window.Telegram?.WebApp;
const API_URL = `${String(CFG.url || '').replace(/\/$/, '')}/functions/v1/api`;
const STAFF = ['master_admin', 'admin', 'moderator', 'analyst'];
const REPORT_CATEGORIES = [
  ['spam', 'Спам и навязчивая реклама'],
  ['scam', 'Мошенничество или обман'],
  ['impersonation', 'Фейковое сообщество или выдача себя за другое'],
  ['dangerous', 'Запрещённый или опасный контент'],
  ['harassment', 'Оскорбления и травля'],
  ['broken_link', 'Ссылка не работает или ведёт не туда'],
  ['other', 'Другая причина'],
];
const STATUS = {
  pending: ['На модерации', 'pending'], approved: ['Опубликовано', 'approved'],
  rejected: ['Отклонено', 'rejected'], changes: ['Нужны исправления', 'changes'],
  hidden: ['Скрыто', 'hidden'], blocked: ['Заблокировано', 'blocked'], frozen: ['Заморожено', 'frozen'], deleted: ['Удалено', 'deleted'], draft: ['Черновик', 'draft']
};
const CARD_THEMES = [{"id":"violet","label":"Фиолетовый","a":"#30245f","b":"#7655d9"},{"id":"ocean","label":"Океан","a":"#123b59","b":"#1689a8"},{"id":"sunset","label":"Закат","a":"#642b42","b":"#d66b54"},{"id":"emerald","label":"Изумруд","a":"#124c43","b":"#229b76"},{"id":"ruby","label":"Рубин","a":"#5c2037","b":"#bd4564"},{"id":"gold","label":"Золото","a":"#59421e","b":"#bd8a36"},{"id":"blue","label":"Синий","a":"#1c3268","b":"#456ed0"},{"id":"midnight","label":"Ночь","a":"#252b42","b":"#59627e"},{"id":"crimson","label":"Бордовый","a":"#4b1025","b":"#a8274e"},{"id":"coral","label":"Коралловый","a":"#78332d","b":"#ed8069"},{"id":"pink","label":"Розовый","a":"#702b58","b":"#dc70ae"},{"id":"lavender","label":"Лавандовый","a":"#40345f","b":"#a58be8"},{"id":"ice","label":"Ледяной","a":"#16485d","b":"#70c9df"},{"id":"turquoise","label":"Бирюзовый","a":"#07545a","b":"#20b9b0"},{"id":"lime","label":"Лаймовый","a":"#344b20","b":"#91b94a"},{"id":"forest","label":"Лесной","a":"#123a2b","b":"#43865b"},{"id":"amber","label":"Янтарный","a":"#60400e","b":"#d69b28"},{"id":"copper","label":"Медный","a":"#57301f","b":"#bd7047"},{"id":"graphite","label":"Графитовый","a":"#25282d","b":"#626b75"},{"id":"plum","label":"Сливовый","a":"#3f204e","b":"#9154a8"},{"id":"mint","label":"Мятный","a":"#205044","b":"#83cdb0"},{"id":"sand","label":"Песочный","a":"#55432d","b":"#c6a878"},{"id":"aurora","label":"Северное сияние","a":"#123b55","b":"#287c83","c":"#8a5cc2"},{"id":"galaxy","label":"Галактика","a":"#21133f","b":"#633b9b","c":"#d05b9c"},{"id":"tropical","label":"Тропики","a":"#064c48","b":"#13a58c","c":"#c5c84b"}];

function fmt(value) {
  const n = Number(value || 0);
  return new Intl.NumberFormat('ru-RU', { notation: n >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n);
}
function telegramLink(username) { return `https://t.me/${String(username || '').replace(/^@/, '')}`; }
function isTelegramDestination(raw) {
  const value = String(raw || '').trim();
  return /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/(?:[a-zA-Z0-9_]{4,32}\/?|\+[a-zA-Z0-9_-]+|joinchat\/[a-zA-Z0-9_-]+)\/?$/i.test(value);
}
function parseTelegramLink(raw) {
  const value = String(raw || '').trim();
  const match = value.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,32})\/?$/i);
  const username = value.startsWith('@') ? value.slice(1) : match?.[1];
  if (!username || !/^[a-zA-Z0-9_]{4,32}$/.test(username)) return null;
  return username.toLowerCase();
}

function PromotionCarousel({ slides, renderCommunityCard, onOpenPromotion }) {
  const trackRef = useRef(null);
  const indexRef = useRef(1);
  const movingRef = useRef(false);
  const dragFrameRef = useRef(0);
  const autoplayTimerRef = useRef(0);
  const pendingDeltaRef = useRef(0);
  const dragRef = useRef({ pointerId: null, startX: 0, startY: 0, startTime: 0, axis: null, dragging: false });
  const loopSlides = useMemo(
    () => slides.length > 1 ? [slides[slides.length - 1], ...slides, slides[0]] : slides,
    [slides]
  );

  const setTrackPosition = (nextIndex, animate = true) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = animate ? '' : 'none';
    track.style.transform = `translate3d(-${nextIndex * 100}%, 0, 0)`;
  };

  const moveTo = (nextIndex) => {
    if (movingRef.current || slides.length <= 1) return;
    movingRef.current = true;
    indexRef.current = nextIndex;
    setTrackPosition(nextIndex, true);
  };

  const restartAutoplay = () => {
    if (autoplayTimerRef.current) window.clearTimeout(autoplayTimerRef.current);
    if (slides.length <= 1) return;
    autoplayTimerRef.current = window.setTimeout(() => {
      if (!movingRef.current) moveTo(indexRef.current + 1);
      restartAutoplay();
    }, 6500);
  };

  useEffect(() => {
    const initialIndex = slides.length > 1 ? 1 : 0;
    indexRef.current = initialIndex;
    movingRef.current = false;
    setTrackPosition(initialIndex, false);
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const track = trackRef.current;
        if (track) track.style.transition = '';
      });
    });

    const track = trackRef.current;
    if (track) {
      track.querySelectorAll('img').forEach((img) => {
        img.loading = 'eager';
        img.fetchPriority = 'high';
        if (typeof img.decode === 'function') img.decode().catch(() => {});
      });
    }
    restartAutoplay();

    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
      if (autoplayTimerRef.current) window.clearTimeout(autoplayTimerRef.current);
      if (dragFrameRef.current) window.cancelAnimationFrame(dragFrameRef.current);
    };
  }, [slides.length]);

  const handlePointerDown = (event) => {
    if (slides.length <= 1 || !event.isPrimary || event.button !== 0) return;
    if (autoplayTimerRef.current) {
      window.clearTimeout(autoplayTimerRef.current);
      autoplayTimerRef.current = 0;
    }
    const track = trackRef.current;
    const transform = track ? window.getComputedStyle(track).transform : 'none';
    const matrix = transform && transform !== 'none' ? transform.match(/^matrix(3d)?\\((.+)\\)$/) : null;
    const values = matrix ? matrix[2].split(',').map(Number) : [];
    const startTranslateX = matrix ? (matrix[1] ? values[12] : values[4]) : -(indexRef.current * (track?.clientWidth || 0));
    if (event.currentTarget?.dataset) delete event.currentTarget.dataset.suppressClick;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      startTranslateX,
      axis: null,
      dragging: true,
    };
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag.dragging || drag.pointerId !== event.pointerId || !track) return;
    const delta = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.axis) {
      const absX = Math.abs(delta);
      const absY = Math.abs(deltaY);
      // Не фиксируем направление из-за первых нескольких пикселей дрожания пальца.
      if (absX > 10 && absX > absY * 1.15) {
        drag.axis = 'horizontal';
        const transform = window.getComputedStyle(track).transform;
        const matrix = transform && transform !== 'none' ? transform.match(/^matrix(3d)?\\((.+)\\)$/) : null;
        const values = matrix ? matrix[2].split(',').map(Number) : [];
        drag.startTranslateX = matrix ? (matrix[1] ? values[12] : values[4]) : -(indexRef.current * track.clientWidth);
        track.style.transition = 'none';
        track.style.transform = `translate3d(${drag.startTranslateX}px, 0, 0)`;
        movingRef.current = false;
        event.currentTarget.dataset.suppressClick = 'true';
      } else if (absY > 10 && absY > absX * 1.15) {
        drag.axis = 'vertical';
      } else {
        return;
      }
    }
    if (drag.axis === 'vertical') {
      drag.dragging = false;
      dragRef.current = { pointerId: null, startX: 0, startY: 0, startTime: 0, axis: null, dragging: false };
      restartAutoplay();
      return;
    }
    if (drag.axis !== 'horizontal') return;
    pendingDeltaRef.current = delta;
    if (!dragFrameRef.current) {
      dragFrameRef.current = window.requestAnimationFrame(() => {
        dragFrameRef.current = 0;
        const currentTrack = trackRef.current;
        if (!currentTrack || !dragRef.current.dragging) return;
        currentTrack.style.transform = `translate3d(${dragRef.current.startTranslateX + pendingDeltaRef.current}px, 0, 0)`;
      });
    }
  };

  const finishPointer = (event, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag.dragging || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.startX;
    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = Math.abs(delta) / elapsed;
    const width = event.currentTarget.clientWidth || 1;
    const wasHorizontal = drag.axis === 'horizontal';
    const shouldChange = !cancelled && wasHorizontal &&
      (Math.abs(delta) > Math.max(42, width * 0.16) || (Math.abs(delta) > 14 && velocity > 0.48));
    dragRef.current = { pointerId: null, startX: 0, startY: 0, startTime: 0, axis: null, dragging: false };
    if (dragFrameRef.current) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = 0;
    }
    if (!wasHorizontal) {
      restartAutoplay();
      return;
    }
    const baseIndex = Math.round(-drag.startTranslateX / width);
    if (shouldChange) {
      const nextIndex = baseIndex + (delta < 0 ? 1 : -1);
      indexRef.current = nextIndex;
      movingRef.current = true;
      setTrackPosition(nextIndex, true);
    } else {
      indexRef.current = baseIndex;
      movingRef.current = true;
      setTrackPosition(baseIndex, true);
    }
    restartAutoplay();
  };

  const handleTransitionEnd = (event) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform' || slides.length <= 1) return;
    const currentIndex = indexRef.current;
    if (currentIndex === slides.length + 1 || currentIndex === 0) {
      const nextIndex = currentIndex === 0 ? slides.length : 1;
      indexRef.current = nextIndex;
      setTrackPosition(nextIndex, false);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const track = trackRef.current;
          if (track) track.style.transition = '';
          movingRef.current = false;
        });
      });
      return;
    }
    movingRef.current = false;
  };

  return (
    <section className="active-promotion-section">
      <div className="promotion-carousel">
        <div className="promotion-carousel-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => {
            if (event.target.closest?.('.featured-visit-button')) return;
            finishPointer(event);
          }}
          onPointerCancel={(event) => {
            if (event.target.closest?.('.featured-visit-button')) return;
            finishPointer(event, true);
          }}
          onLostPointerCapture={(event) => {
            if (event.target.closest?.('.featured-visit-button')) return;
            finishPointer(event, true);
          }}>
          <div ref={trackRef} className="promotion-carousel-track" onTransitionEnd={handleTransitionEnd}>
            {loopSlides.map((item, slideIndex) => item.isAdPlaceholder ? (
              <div className="promotion-carousel-slide" key={`${item.id}-loop-${slideIndex}`}>
                <div className="promotion-admin-item promotion-featured-card">
                  <div className="featured-promotion-card promotion-ad-placeholder">
                    <div className="promotion-ad-copy">
                      <span className="eyebrow">BENDOR-X · РЕКЛАМНОЕ МЕСТО</span>
                      <h2>Здесь может быть Ваша реклама</h2>
                      <p>Покажите своё сообщество аудитории Bendor-X. Выберите одобренную группу и запустите продвижение за Telegram Stars.</p>
                    </div>
                    <button type="button" className="featured-visit-button" onClick={onOpenPromotion}>Разместить своё сообщество</button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="promotion-carousel-slide" key={`${item.promotion_id}-loop-${slideIndex}`}>
                <div className="promotion-admin-item promotion-featured-card">
                  {renderCommunityCard(item)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [tab, setTab] = useState('home');
  const [homeExitArmed, setHomeExitArmed] = useState(false);
  const [showCatalogTopButton, setShowCatalogTopButton] = useState(false);
  const publicRequestIdRef = useRef(0);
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
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportUnread, setSupportUnread] = useState(false);
  const [supportAdminUnread, setSupportAdminUnread] = useState(false);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportCreateOpen, setSupportCreateOpen] = useState(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportCategory, setSupportCategory] = useState('technical');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportReplyDraft, setSupportReplyDraft] = useState('');
  const [supportSelectedTicketId, setSupportSelectedTicketId] = useState(null);
  const [supportSending, setSupportSending] = useState(false);
  const [supportAdminTickets, setSupportAdminTickets] = useState([]);
  const [supportAdminSelectedId, setSupportAdminSelectedId] = useState(null);
  const [supportAdminOpen, setSupportAdminOpen] = useState(false);
  const [supportAdminView, setSupportAdminView] = useState('active');
  const [supportAdminReplyDraft, setSupportAdminReplyDraft] = useState('');
  const [supportAdminSending, setSupportAdminSending] = useState(false);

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

  const loadPublic = useCallback(async (opts = {}) => {
    if (!supabase) throw new Error('Не найдена конфигурация Supabase. Проверь config.js.');
    const requestId = ++publicRequestIdRef.current;
    const q = opts.query ?? query;
    const cat = opts.category ?? category;
    const order = opts.sort ?? sort;
    const [catResult, listResult, mediaResult] = await Promise.all([
      supabase.rpc('tx_categories'),
      supabase.rpc('tx_catalog', { p_q: q.trim() || null, p_cat: cat === 'all' ? null : Number(cat), p_sort: order, p_limit: 1000 }),
      supabase.rpc('tx_media')
    ]);
    // Не позволяем более старому запросу перезаписать результаты нового выбора.
    if (requestId !== publicRequestIdRef.current) return;
    if (catResult.error) throw catResult.error;
    if (listResult.error) throw listResult.error;
    setCategories(catResult.data || []);
    setCommunities(listResult.data || []);
    const map = {};
    (mediaResult.data || []).forEach((item) => { map[item.id] = item.avatar_path; });
    setMedia(map);
  }, [query, category, sort]);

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

  const loadLeaderboard = useCallback(async (opts = {}) => {
    if (!supabase) throw new Error('Не найдена конфигурация Supabase. Проверь config.js.');
    const metric = opts.metric || leaderboardMetric;
    const period = opts.period || leaderboardPeriod;
    setLeaderboardLoading(true);
    try {
      const { data, error: leaderboardError } = await supabase.rpc('tx_leaderboard', {
        p_metric: metric,
        p_period: period,
        p_limit: 10
      });
      if (leaderboardError) throw leaderboardError;
      setLeaderboard(data || []);
    } finally {
      setLeaderboardLoading(false);
    }
  }, [leaderboardMetric, leaderboardPeriod]);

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

  const openSupportTicket = async (ticketId) => {
    try {
      await api('support_mark_read', { ticket_id: ticketId });
      setSupportTickets(current => current.map(ticket => Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_user: false } : ticket));
      setSupportUnread(supportTickets.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_user));
    } catch (err) { notify(err.message || 'Не удалось открыть обращение.'); }
    setSupportSelectedTicketId(Number(ticketId));
    setSupportReplyDraft('');
  };

  const openAdminSupportTicket = async (ticketId) => {
    try {
      await api('support_admin_mark_read', { ticket_id: ticketId });
      setSupportAdminTickets(current => current.map(ticket => Number(ticket.id) === Number(ticketId) ? { ...ticket, unread_for_staff: false } : ticket));
      setSupportAdminUnread(supportAdminTickets.some(ticket => Number(ticket.id) !== Number(ticketId) && ticket.unread_for_staff));
    } catch (err) { notify(err.message || 'Не удалось открыть обращение.'); }
    setSupportAdminSelectedId(Number(ticketId));
    setSupportAdminReplyDraft('');
  };

  const createSupportTicket = async (event) => {
    event.preventDefault();
    if (supportSending) return;
    setSupportSending(true);
    try {
      const created = await api('support_create', { subject: supportSubject.trim(), category: supportCategory, message: supportMessage.trim() });
      setSupportSubject(''); setSupportMessage(''); setSupportCreateOpen(false);
      await loadSupportTickets();
      setSupportSelectedTicketId(Number(created.id));
      notify('Обращение отправлено. Мы ответим здесь.');
    } catch (err) { notify(err.message || 'Не удалось отправить обращение.'); }
    finally { setSupportSending(false); }
  };

  const replySupportTicket = async (event) => {
    event.preventDefault();
    const message = supportReplyDraft.trim();
    if (!supportSelectedTicketId || message.length < 2 || supportSending) return;
    setSupportSending(true);
    try {
      await api('support_reply', { ticket_id: supportSelectedTicketId, message });
      setSupportReplyDraft('');
      await loadSupportTickets();
      notify('Сообщение отправлено.');
    } catch (err) { notify(err.message || 'Не удалось отправить сообщение.'); }
    finally { setSupportSending(false); }
  };

  const replyAdminSupportTicket = async (event) => {
    event.preventDefault();
    const message = supportAdminReplyDraft.trim();
    if (!supportAdminSelectedId || message.length < 2 || supportAdminSending) return;
    setSupportAdminSending(true);
    try {
      await api('support_admin_reply', { ticket_id: supportAdminSelectedId, message });
      setSupportAdminReplyDraft('');
      await loadAdmin();
      notify('Ответ отправлен пользователю.');
    } catch (err) { notify(err.message || 'Не удалось отправить ответ.'); }
    finally { setSupportAdminSending(false); }
  };

  const setAdminSupportStatus = async (ticketId, status) => {
    try {
      await api('support_admin_status', { ticket_id: ticketId, status });
      await loadAdmin();
      setSupportAdminSelectedId(null);
      setSupportAdminReplyDraft('');
      if (status === 'in_progress') setSupportAdminView('active');
      notify(status === 'resolved' ? 'Обращение перемещено в архив.' : status === 'in_progress' ? 'Обращение возвращено в работу.' : 'Статус обращения обновлён.');
    } catch (err) { notify(err.message || 'Не удалось изменить статус.'); }
  };

  const loadStaff = useCallback(async () => {
    if (!initData || me?.role !== 'master_admin') return;
    setStaffLoading(true);
    try { setStaffMembers(await api('staff_list') || []); }
    finally { setStaffLoading(false); }
  }, [api, initData, me?.role]);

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

  useEffect(() => {
    if (!initData) return;
    const checkSupportUnread = async () => {
      try {
        let tickets = await api('support_list') || [];
        if (supportSelectedTicketId && tickets.some(ticket => Number(ticket.id) === Number(supportSelectedTicketId) && ticket.unread_for_user)) {
          await api('support_mark_read', { ticket_id: supportSelectedTicketId });
          tickets = tickets.map(ticket => Number(ticket.id) === Number(supportSelectedTicketId) ? { ...ticket, unread_for_user: false } : ticket);
        }
        setSupportTickets(tickets);
        setSupportUnread(tickets.some(ticket => ticket.unread_for_user));
        if (isStaff) {
          let staffTickets = await api('support_admin_list') || [];
          if (supportAdminSelectedId && staffTickets.some(ticket => Number(ticket.id) === Number(supportAdminSelectedId) && ticket.unread_for_staff)) {
            await api('support_admin_mark_read', { ticket_id: supportAdminSelectedId });
            staffTickets = staffTickets.map(ticket => Number(ticket.id) === Number(supportAdminSelectedId) ? { ...ticket, unread_for_staff: false } : ticket);
          }
          setSupportAdminTickets(staffTickets);
          setSupportAdminUnread(staffTickets.some(ticket => ticket.unread_for_staff));
        }
      } catch { /* Индикаторы обновятся при следующей проверке. */ }
    };
    const timer = window.setInterval(checkSupportUnread, 30000);
    return () => window.clearInterval(timer);
  }, [api, initData, isStaff, supportSelectedTicketId, supportAdminSelectedId]);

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

  const reloadEverything = async () => {
    await loadPublic();
    if (initData) await loadMe();
    if (isStaff) await loadAdmin();
  };

  const changeVote = async (id) => {
    try {
      if (!initData) return notify('Войди через Telegram, чтобы голосовать.');
      const voteId = Number(id);
      const removingVote = votedIds.has(voteId);
      await api(removingVote ? 'unvote' : 'vote', { id });
      // Update the local profile immediately; the vote itself is already saved by the API.
      setMe((current) => {
        if (!current) return current;
        const currentVotes = (current.voted || []).map(Number);
        const nextVotes = removingVote
          ? currentVotes.filter((value) => value !== voteId)
          : [...new Set([...currentVotes, voteId])];
        return { ...current, voted: nextVotes };
      });
      if (removingVote) {
        setVoteNoticeIds((current) => {
          const next = new Set(current);
          next.delete(voteId);
          return next;
        });
        notify('Голос отменён');
      } else {
        // Show the red confirmation immediately after the vote API succeeds.
        setVoteNoticeIds((current) => new Set([...current, voteId]));
        window.setTimeout(() => {
          setVoteNoticeIds((current) => {
            const next = new Set(current);
            next.delete(voteId);
            return next;
          });
        }, 1000);
      }
      await reloadEverything();
    } catch (err) { notify(err.message); }
  };

  const changeFavorite = async (id) => {
    try {
      await api('fav', { id });
      await loadMe();
      notify(favoriteIds.has(Number(id)) ? 'Удалено из избранного' : 'Добавлено в избранное');
    } catch (err) { notify(err.message); }
  };

  const openCommunity = (item) => {
    setDetails(item);
    if (!item?.website_url && item?.id && initData) {
      api('community_website', { id: item.id }).then((result) => {
        if (!result?.website_url) return;
        setDetails((current) => current && Number(current.id) === Number(item.id)
          ? { ...current, website_url: result.website_url }
          : current);
      }).catch(() => {});
    }
  };

  const openExternalSite = (url) => {
    const value = String(url || '').trim();
    if (!/^https:\/\//i.test(value)) return notify('Ссылка на сайт недоступна или некорректна.');
    if (tg?.openLink) tg.openLink(value);
    else window.open(value, '_blank', 'noopener,noreferrer');
  };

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

  const filteredAdminItems = useMemo(() => {
    const needle = adminCommunityQuery.trim().toLocaleLowerCase('ru');
    return (adminItems || []).filter((item) => {
      const isDeleted = Boolean(item.deleted_at) || item.status === 'deleted';
      const isFrozen = !isDeleted && item.status === 'frozen';
      const inTab = adminCommunityTab === 'deleted' ? isDeleted
        : adminCommunityTab === 'frozen' ? isFrozen : !isDeleted && !isFrozen;
      if (!inTab) return false;
      if (!needle) return true;
      return [item.title, item.username, item.link].some((value) => String(value || '').toLocaleLowerCase('ru').includes(needle));
    });
  }, [adminItems, adminCommunityTab, adminCommunityQuery]);

  const adminCommunityCounts = useMemo(() => (adminItems || []).reduce((counts, item) => {
    if (Boolean(item.deleted_at) || item.status === 'deleted') counts.deleted += 1;
    else if (item.status === 'frozen') counts.frozen += 1;
    else counts.active += 1;
    return counts;
  }, { active: 0, frozen: 0, deleted: 0 }), [adminItems]);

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
  const favCommunities = useMemo(() => communities.filter((x) => favoriteIds.has(Number(x.id))), [communities, favoriteIds]);
  const votedCommunities = useMemo(() => communities.filter((x) => votedIds.has(Number(x.id))), [communities, votedIds]);
  const myCommunities = (me?.communities || []).map((item) => {
    const edit = (me?.community_edits || []).find((entry) => Number(entry.community_id) === Number(item.id));
    return edit ? { ...item, edit_status: edit.status, edit_reason: edit.reject_reason, edit_created_at: edit.created_at } : item;
  });
  const categoryLabel = (id) => categories.find((x) => Number(x.id) === Number(id))?.title || 'Без категории';
  const categoryNames = (item) => {
    const ids = Array.isArray(item?.category_ids) && item.category_ids.length
      ? item.category_ids : item?.category_id ? [item.category_id] : [];
    const names = [...new Set(ids.map((id) => categoryLabel(id)))];
    return names.length ? names.join(' · ') : (item?.category || 'Без категории');
  };
  const categoryCountLabel = (count) => {
    const n = Math.abs(Number(count)) % 100;
    const last = n % 10;
    if (n >= 11 && n <= 14) return 'категорий';
    if (last === 1) return 'категория';
    if (last >= 2 && last <= 4) return 'категории';
    return 'категорий';
  };
  const avatarUrl = (item) => { const path = media[item.id] || item.avatar_path; return path ? `${CFG.url}/storage/v1/object/public/community-media/${path}` : ''; };

  const CommunityCard = ({ item, compact = false, badge = '', featured = false }) => (
    <article className={`community-card ${compact ? 'compact' : ''} ${featured ? 'featured-promotion-card' : ''} card-theme-${CARD_THEMES.some((theme) => theme.id === item.card_theme) ? item.card_theme : 'default'} ${item.card_emoji ? 'has-card-emoji' : ''} ${avatarUrl(item) ? 'community-card-art' : ''}`} style={avatarUrl(item) ? {'--community-art': `url("${avatarUrl(item)}")`} : undefined}>
      {item.card_emoji && <div className="community-emoji-pattern" aria-hidden="true">{Array.from({length:12},(_,i)=><span key={i} className={`emoji-mark emoji-mark-${i+1}`}>{item.card_emoji}</span>)}</div>}
      <button className="community-main" onClick={() => featured ? openCommunity(item) : item.is_external_promotion ? openTelegram(item.link || item.username) : openCommunity(item)}>
        {avatarUrl(item) ? <img className="avatar" src={avatarUrl(item)} alt="" /> : <div className="avatar fallback">{(item.title || '?').slice(0, 1).toUpperCase()}</div>}
        <span className="community-copy">
          <strong>{item.title}</strong>
          {badge && <span className="community-card-badge">{badge}</span>}
          {!featured && <small>{item.username && !String(item.username).startsWith('priv_') ? `@${item.username}` : 'Закрытое сообщество'} <i>·</i> {categoryNames(item)}</small>}
          {!compact && <span className="community-description">{item.description || 'Описание пока не добавлено.'}</span>}
          {!featured && !item.is_external_promotion && <span className="community-meta"><span><ThumbsUp size={13}/>{fmt(item.votes)}</span><span><Flame size={13}/>{fmt(item.growth)} за 7 дней</span></span>}
        </span>
      </button>
      {featured && <div className="featured-actions">
        <button type="button" className="featured-visit-button" onClick={(event) => {
          const viewport = event.currentTarget.closest('.promotion-carousel-viewport');
          if (viewport?.dataset.suppressClick === 'true') {
            delete viewport.dataset.suppressClick;
            event.preventDefault();
            return;
          }
          openCommunity(item);
        }}>Смотреть</button>
        {!item.is_external_promotion && <button type="button" className={`favorite-button ${favoriteIds.has(Number(item.id)) ? 'favorite-selected' : ''}`} onClick={() => changeFavorite(item.id)} aria-label={favoriteIds.has(Number(item.id)) ? 'Убрать из избранного' : 'Добавить в избранное'} title={favoriteIds.has(Number(item.id)) ? 'Убрать из избранного' : 'Добавить в избранное'}><Bookmark size={16}/></button>}
      </div>}
      {!featured && <div className="community-actions">
        {!item.is_external_promotion && (voteNoticeIds.has(Number(item.id))
          ? <span className="vote-button vote-confirmed" role="status">Вы проголосовали</span>
          : !votedIds.has(Number(item.id)) && <button className="vote-button" onClick={() => changeVote(item.id)}><ThumbsUp size={15}/> Голос</button>)}
        <button type="button" className={`favorite-button ${favoriteIds.has(Number(item.id)) ? 'favorite-selected' : ''}`} onClick={() => changeFavorite(item.id)} aria-label={favoriteIds.has(Number(item.id)) ? 'Убрать из избранного' : 'Добавить в избранное'} title={favoriteIds.has(Number(item.id)) ? 'Убрать из избранного' : 'Добавить в избранное'}><Bookmark size={16}/></button>
      </div>}
    </article>
  );

  const PageHeader = ({ eyebrow, title, subtitle, action }) => {
    const showProfileBack = ['notifications', 'admin', 'support', 'profile-publications', 'profile-votes', 'profile-favorites', 'publication-detail'].includes(tab);
    return (
      <div className={`page-heading ${showProfileBack ? 'page-heading-with-back' : ''}`}>
        {showProfileBack && <button className="icon-button page-back-button" aria-label="Назад в профиль" title="Назад в профиль" onClick={() => setTab(tab === 'publication-detail' ? 'profile-publications' : 'profile')}><ArrowLeft size={19}/></button>}
        <div className="page-heading-copy">{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
        {action}
      </div>
    );
  };

  const nav = [
    ['home', Home, 'Главная'], ['catalog', List, 'Категории'], ['add', Plus, 'Добавить'], ['rating', Trophy, 'Рейтинг'], ['profile', Users, 'Профиль']
  ];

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

  const renderHome = () => (
    <>
      <PromotionCarousel
        slides={promotionSlides}
        renderCommunityCard={(item) => <CommunityCard item={item} featured />}
        onOpenPromotion={() => setPromotionOpen(true)}
      />
      <section className={"surprise-section " + (surpriseState.phase !== "idle" ? "is-rolling" : "")}>
        <button type="button" className="surprise-button" onClick={startSurprise} disabled={surpriseState.phase !== "idle"}>
          <span className="surprise-icon"><Dices size={25} strokeWidth={1.9}/></span>
          <span><b>{surpriseState.phase === "idle" ? "Удиви меня" : surpriseState.phase === "spinning" ? "Крутим рулетку…" : "Твой сюрприз!"}</b><small>{surpriseState.phase === "idle" ? "Открой для себя новое сообщество" : surpriseState.phase === "spinning" ? "Выбираем случайное сообщество" : "Открываем сообщество в Telegram"}</small></span>
          <span className="surprise-arrow" aria-hidden="true">
            <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle className="surprise-ripple ripple-one" cx="40" cy="40" r="11"/>
              <circle className="surprise-ripple ripple-two" cx="40" cy="40" r="11"/>
              <circle className="surprise-ripple ripple-three" cx="40" cy="40" r="11"/>
            </svg>
          </span>
        </button>
        {surpriseState.phase !== "idle" && <div className={"surprise-roulette " + (surpriseState.phase === "spinning" ? "rolling" : "revealed")}>
          <span className="surprise-roulette-marker" aria-hidden="true"/>
          <div className="surprise-roulette-window" ref={surpriseWindowRef}>
            <div className="surprise-roulette-track" style={{ transform: surpriseState.animate ? `translateX(-${surpriseState.stopOffset || 0}px)` : 'translateX(0)' }}>
              {surpriseState.track.map((item, index) => <div ref={index === surpriseState.winnerIndex ? surpriseWinnerRef : undefined} className={"surprise-reel-item" + (index === surpriseState.winnerIndex ? " winner" : "")} key={index}>
                {avatarUrl(item) ? <img src={avatarUrl(item)} alt=""/> : <span className="surprise-avatar-fallback">{(item.title || "?").slice(0,1).toUpperCase()}</span>}
                <b>{item.title || "Сообщество"}</b>
                <small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'}</small>
              </div>)}
            </div>
          </div>
          <div className="surprise-roulette-caption">{surpriseState.phase === "spinning" ? "Выбираем случайное сообщество…" : "Сообщество выбрано"}</div>
        </div>}
      </section>
      <div className="section-head home-section-heading">
        <div><h2>{query.trim() ? 'Результаты поиска' : 'Все каналы'}</h2><p className="home-section-note">{query.trim() ? `По запросу «${query.trim()}»` : 'Сначала сообщества с наибольшим количеством голосов.'}</p></div>
        {query.trim() && <button className="text-action" onClick={()=>{setQuery('');loadPublic({query:'',category:'all',sort:'top'}).catch(err=>notify(err.message));}}>Очистить поиск <X size={14}/></button>}
      </div>
      {homeCommunities.length
        ? <div className="community-list">{homeCommunities.map(item=><CommunityCard key={item.id} item={item}/>)}</div>
        : <EmptyState text={query.trim() ? 'По этому запросу ничего не найдено. Попробуй другое название или @username.' : 'Пока нет одобренных сообществ. После модерации каналы появятся здесь.'}/>}
    </>
  );

  const selectCatalogCategory = (nextCategory) => {
    setCategory(nextCategory);
    loadPublic({ query, category: nextCategory, sort: 'top' }).catch(err => notify(err.message));
    window.requestAnimationFrame(() => {
      document.getElementById('catalog-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const renderCatalog = () => (
    <>
      <PageHeader eyebrow="ПОИСК ПО ТЕМАМ И СООБЩЕСТВАМ" title="Категории" subtitle="Выбери интересующую тему — сообщества откроются сразу."/>
      <div className="categories-picker-head">
        <div><span className="eyebrow">ТЕМАТИКИ</span><h2>Что тебя интересует?</h2></div>
        <span className="categories-picker-count">{categories.length} {categoryCountLabel(categories.length)}</span>
      </div>
      <div className="categories-page-grid">
        <button className={`category-list-item ${category==='all'?'category-list-item-active':''}`} aria-pressed={category==='all'} onClick={()=>selectCatalogCategory('all')}>
          <span className="category-symbol"><Grid2X2 size={17}/></span>
          <span className="category-list-copy"><b>Все сообщества</b><small>{fmt(categories.reduce((sum,item)=>sum+Number(item.groups||0),0))} сообществ</small></span>
          {category==='all' ? <Check size={18}/> : <ChevronRight size={17}/>}
        </button>
        {filteredCategories.map((item,index)=>(
          <button className={`category-list-item ${category===String(item.id)?'category-list-item-active':''}`} key={item.id} aria-pressed={category===String(item.id)} onClick={()=>selectCatalogCategory(String(item.id))}>
            <span className={`category-symbol tone-${index%6}`}>{item.icon || '✦'}</span>
            <span className="category-list-copy"><b>{item.title}</b><small>{fmt(item.groups)} сообществ</small></span>
            {category===String(item.id) ? <Check size={18}/> : <ChevronRight size={17}/>}
          </button>
        ))}
      </div>
      <div id="catalog-results" className="categories-results-anchor">
        <div className="section-head categories-community-heading">
          <div><div className="eyebrow">РЕЗУЛЬТАТЫ</div><h2>{category==='all'?'Все сообщества':categoryLabel(category)}</h2></div>
          {category!=='all' && <button className="text-action" onClick={()=>selectCatalogCategory('all')}>Все категории <X size={14}/></button>}
        </div>
        <div className="search-box">
          <Search size={18}/>
          <input value={query} onChange={(e)=>setQuery(e.target.value)} onKeyDown={(e)=>e.key==='Enter'&&loadPublic({query:e.target.value,category,sort:'top'}).catch(err=>notify(err.message))} placeholder="Поиск сообществ, каналов и @username"/>
          <button onClick={()=>loadPublic({query,category,sort:'top'}).catch(err=>notify(err.message))}><ArrowRight size={17}/></button>
        </div>
        {filtered.length ? <div className="community-list categories-community-list">{filtered.map(item=><CommunityCard key={item.id} item={item}/>)}</div> : <EmptyState text="Сообщества не найдены. Попробуй другую категорию или поисковый запрос."/>}
      </div>
    </>
  );

  const renderAdd = () => (
    <>
      <PageHeader eyebrow="РАСШИРЯЙ АУДИТОРИЮ" title="Добавить сообщество" subtitle="Отправь заявку. После проверки модератором публикация появится в каталоге."/>
      {!initData ? <TelegramGate/> : <form className="form-panel" onSubmit={submitCommunity}>
        <div className="form-section-title"><div><b>Основная информация</b><small>Расскажи о своём сообществе</small></div></div>
        <div className="connected-communities-picker">
          <button type="button" className="connected-communities-trigger" onClick={loadConnectedCommunities} disabled={connectedCommunitiesLoading}>
            {connectedCommunitiesLoading ? <LoaderCircle className="spin" size={17}/> : <List size={17}/>}
            Выбрать из списка своих сообществ
            <ChevronRight size={16}/>
          </button>
          {connectedCommunitiesOpen && <div className="connected-communities-panel">
            <div className="connected-communities-head">
              <b>Мои сообщества в Telegram</b>
              <button type="button" onClick={()=>setConnectedCommunitiesOpen(false)} aria-label="Закрыть список"><X size={16}/></button>
            </div>
            {connectedCommunitiesLoading ? <div className="connected-communities-empty"><LoaderCircle className="spin" size={18}/> Проверяем подключённые сообщества…</div>
              : connectedCommunities.length ? <div className="connected-communities-list">
                {connectedCommunities.map(item => <button type="button" key={String(item.chat_id)} className="connected-community-option" disabled={item.status !== 'ready'} onClick={()=>selectConnectedCommunity(item)}>
                  <span className="connected-community-avatar">{item.avatar_url ? <img src={item.avatar_url} alt="" referrerPolicy="no-referrer"/> : (item.title || '?').slice(0,1).toUpperCase()}</span>
                  <span className="connected-community-copy"><b>{item.title || 'Без названия'}</b><small>{item.status === 'ready' ? (item.kind === 'channel' ? 'Канал' : 'Группа') + (item.username ? ' · @' + item.username : ' · Закрытое сообщество — нужна ссылка-приглашение') : item.status === 'bot_needs_admin' ? 'Нужно выдать боту права администратора' : 'Не удалось проверить права'}</small></span>
                  {item.status === 'ready' ? <Check size={17}/> : <ShieldCheck size={17}/>}
                </button>)}
              </div> : <div className="connected-communities-empty">Пока нет подключённых сообществ. Добавь бота Bendor-X в свою группу или канал и выдай ему права администратора. Если бот уже был добавлен раньше, удали его и добавь снова, чтобы Telegram передал событие подключения.</div>}
            <small className="connected-communities-note">В списке отображаются сообщества, которые бот обнаружил и где Telegram подтвердил твои права администратора. Для закрытого сообщества после выбора вставь пригласительную ссылку t.me/+… — она будет использоваться для перехода из каталога.</small>
          </div>}
        </div>
        <label>Тип сообщества</label><div className="choice-row"><button type="button" className={add.kind === 'channel' ? 'chosen' : ''} onClick={() => setAdd({...add,kind:'channel'})}>Канал</button><button type="button" className={add.kind === 'group' ? 'chosen' : ''} onClick={() => setAdd({...add,kind:'group'})}>Группа / чат</button></div>
        <label>Ссылка Telegram</label>
        <div className="telegram-link-loader">
          <input required value={add.link} onChange={(e) => {
            telegramPreviewRequestRef.current += 1;
            setFetchingTelegramInfo(false);
            setTelegramInfoLoaded(false);
            if (!privateCommunityChatId) setConnectedCommunityChatId('');
            setAdd(current => ({...current,link:e.target.value,title:telegramInfoLoaded?'':current.title,description:telegramInfoLoaded?'':current.description}));
            if (telegramAvatarLoaded) { setImageFile(null); setImagePreview(''); setTelegramAvatarLoaded(false); }
          }} placeholder="https://t.me/your_channel или @username"/>
          <button type="button" className="telegram-fetch-button" onClick={() => fetchTelegramInfo(add.link)} disabled={fetchingTelegramInfo || !parseTelegramLink(add.link)}>
            {fetchingTelegramInfo ? <LoaderCircle className="spin" size={16}/> : <RefreshCw size={16}/>}
            {fetchingTelegramInfo ? 'Загружаем' : 'Повторить'}
          </button>
        </div>
        {privateCommunityChatId && <small className="telegram-info-success"><ShieldCheck size={13}/> Закрытая группа выбрана. Убедись, что указана её действующая пригласительная ссылка.</small>}
        {fetchingTelegramInfo && <small className="telegram-info-success"><LoaderCircle className="spin" size={13}/> Ссылка распознана — автоматически загружаем данные Telegram…</small>}
        {telegramInfoLoaded && <small className="telegram-info-success"><Check size={13}/> Данные Telegram загружены автоматически — поля ниже можно редактировать.</small>}
        <label>Ссылка на сайт <small>(необязательно)</small></label>
        <input type="url" inputMode="url" value={add.website_url} onChange={(e)=>setAdd(current=>({...current,website_url:e.target.value}))} placeholder="https://example.com"/>
        <small className="field-hint">Добавьте сайт или партнёрскую ссылку. После публикации появится отдельная кнопка «Открыть сайт».</small>
        <label>Название</label><input required minLength={2} maxLength={80} value={add.title} onChange={(e) => setAdd({...add,title:e.target.value})} placeholder="Название канала или группы"/>
        <label>Категории <small>от 1 до 3 · выбрано {add.category_ids.length}/3</small></label>
        <div className="add-category-selector">
          <button type="button" className={`add-category-trigger ${addCategoriesOpen ? 'is-open' : ''}`} aria-expanded={addCategoriesOpen} onClick={()=>setAddCategoriesOpen(open=>!open)}>
            <span className="add-category-trigger-icon"><Grid2X2 size={18}/></span>
            <span className="add-category-trigger-copy">
              <b>{add.category_ids.length ? 'Категории выбраны' : 'Выбрать категории'}</b>
              <small>{add.category_ids.length ? categories.filter(c=>add.category_ids.includes(Number(c.id))).map(c=>c.title).join(' · ') : 'Нажми, чтобы открыть список'}</small>
            </span>
            <span className="add-category-trigger-count">{add.category_ids.length}/3</span>
            <ChevronDown className="add-category-trigger-chevron" size={18}/>
          </button>
          {addCategoriesOpen && <div className="category-grid add-category-grid" role="group" aria-label="Выбор до трёх категорий">
            {categories.map((c,index)=>{
              const selected = add.category_ids.includes(Number(c.id));
              const limitReached = add.category_ids.length >= 3 && !selected;
              return <button type="button" key={c.id} disabled={limitReached} className={`category-tile ${selected?'category-tile-active':''}`} aria-pressed={selected} onClick={()=>setAdd(current=>({...current,category_ids:selected?current.category_ids.filter(id=>id!==Number(c.id)):[...current.category_ids,Number(c.id)]}))}>
                <span className={`category-symbol tone-${index%6}`}>{c.icon || '✦'}</span>
                <span><b>{c.title}</b>{!['покупки и скидки','технологии'].includes(String(c.title || '').trim().toLocaleLowerCase('ru')) && <small>{fmt(c.groups)} сообществ</small>}</span>
                {selected ? <Check size={17}/> : <ChevronRight size={16}/>}
              </button>;
            })}
          </div>}
        </div>
        {!add.category_ids.length && <small className="add-category-hint">Выбери минимум одну категорию. Можно выбрать до трёх.</small>}
        <label>Оформление карточки</label>
        <div className="auto-card-note">Цвета и фон будут автоматически подстраиваться под фотографию сообщества.</div>
        <div className={`card-live-preview card-theme-${add.card_theme} ${imagePreview ? 'community-card-art' : ''}`} style={imagePreview ? {'--community-art': `url("${imagePreview}")`} : undefined}>
          <div className="card-preview-content"><small>АВТОМАТИЧЕСКОЕ ОФОРМЛЕНИЕ</small><b>{add.title.trim() || 'Название твоего канала'}</b><span>{add.description.trim() || 'Фон будет создан из фотографии сообщества'}</span></div>
        </div>        <label>Описание <small>до 500 символов</small></label><textarea rows={4} maxLength={500} value={add.description} onChange={(e) => setAdd({...add,description:e.target.value})} placeholder="Чем полезно ваше сообщество?"/>
        <label>Теги <small>через запятую, максимум 5</small></label><input value={add.tags} onChange={(e) => setAdd({...add,tags:e.target.value})} placeholder="Новости, технологии, обучение"/>
        <div className="upload-box"><div className="upload-preview">{imagePreview ? <img src={imagePreview} alt="Предпросмотр"/> : <ImagePlus size={24}/>}</div><div><b>Аватар сообщества</b><small>{telegramAvatarLoaded ? 'Загружен из Telegram · можно заменить вручную' : 'Необязательно · JPG, PNG или WebP · до 8 МБ'}</small><label className="upload-link">Выбрать изображение<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e)=>{const f=e.target.files?.[0];if(!f)return;setImageFile(f);setImagePreview(URL.createObjectURL(f));setTelegramAvatarLoaded(false);}}/></label></div></div>
        <button className="primary-button full" disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={17}/> : <Send size={16}/>} Отправить на модерацию</button>
      </form>}
    </>
  );

  const renderRating = () => (
    <>
      <PageHeader eyebrow="ТАБЛИЦА ЛИДЕРОВ" title="Рейтинг сообществ" subtitle="Десять лучших по голосам или реальным переходам в Telegram."/>
      <div className="leaderboard-metric-tabs">
        <button className={leaderboardMetric==='votes'?'active':''} onClick={()=>setLeaderboardMetric('votes')}><ThumbsUp size={16}/> По голосам</button>
        <button className={leaderboardMetric==='clicks'?'active':''} onClick={()=>setLeaderboardMetric('clicks')}><ExternalLink size={16}/> По переходам</button>
      </div>
      <div className="leaderboard-period-tabs">
        <button className={leaderboardPeriod==='all'?'active':''} onClick={()=>setLeaderboardPeriod('all')}>За всё время</button>
        <button className={leaderboardPeriod==='7d'?'active':''} onClick={()=>setLeaderboardPeriod('7d')}>7 дней</button>
        <button className={leaderboardPeriod==='30d'?'active':''} onClick={()=>setLeaderboardPeriod('30d')}>30 дней</button>
      </div>
      <div className="leaderboard-caption">{leaderboardMetric==='votes'?'Места определяются количеством действительных голосов.':'Учитываются нажатия на кнопку перехода в Telegram.'}</div>
      {leaderboardLoading
        ? <div className="loading-state"><LoaderCircle className="spin" size={24}/> Загружаем таблицу лидеров...</div>
        : leaderboard.length ? <div className="leaderboard-table-wrap">
          <table className="leaderboard-table">
            <thead><tr><th>Место</th><th>Сообщество</th><th>{leaderboardMetric==='votes'?'Голоса':'Переходы'}</th></tr></thead>
            <tbody>{leaderboard.slice(0,10).map((item,index)=>(
              <tr key={item.id} className={index < 3 ? `leaderboard-medal-row medal-${index+1}` : ''}>
                <td><span className={`leaderboard-place place-${index+1}`}>{index===0 && <Crown className="leaderboard-crown" size={17} strokeWidth={2.4}/>}<span>{index+1}</span></span></td>
                <td><button className="leaderboard-channel" onClick={()=>openCommunity(item)}>
                  {avatarUrl(item)?<img src={avatarUrl(item)} alt=""/>:<span className="avatar fallback">{(item.title||'?').slice(0,1).toUpperCase()}</span>}
                  <span><b>{item.title}</b><small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'} · {categoryNames(item)}</small></span>
                </button></td>
                <td><strong className="leaderboard-score">{fmt(item.metric_value)}</strong></td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <EmptyState text={leaderboardMetric==='votes'?'За выбранный период голосов пока нет.':'За выбранный период переходов пока нет.'}/>}
    </>
  );

  const renderProfile = () => (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Профиль" subtitle="Твои публикации, голоса и сохранённые сообщества."/>
      {!initData ? <TelegramGate/> : <>
        <div className="profile-card"><div className="profile-avatar">{telegramUser?.photo_url ? <img src={telegramUser.photo_url} alt=""/> : (telegramUser?.first_name || 'T').slice(0,1).toUpperCase()}</div><div className="profile-info"><b>{[telegramUser?.first_name,telegramUser?.last_name].filter(Boolean).join(' ') || 'Пользователь Telegram'}</b><span>@{telegramUser?.username || 'telegram_user'}</span><small className="role-pill">{me?.role || 'user'}</small></div><ShieldCheck className="profile-shield" size={21}/></div>
        <div className="metric-grid"><Metric icon={ThumbsUp} value={me?.voted?.length || 0} label="Голосов"/><Metric icon={Bookmark} value={me?.favs?.length || 0} label="Избранное"/><Metric icon={FileText} value={myCommunities.length} label="Публикации"/></div>
        <div className="profile-menu">
          <button onClick={()=>setTab('profile-publications')}><FileText/><span><b>Мои публикации</b><small>Статус заявок и статистика</small></span><ChevronRight/></button>
          <button onClick={()=>setTab('profile-votes')}><ThumbsUp/><span><b>Мои голосования</b><small>Сообщества, за которые ты голосовал</small></span><ChevronRight/></button>
          <button onClick={()=>setTab('profile-favorites')}><Bookmark/><span><b>Избранное</b><small>Сохранённые сообщества</small></span><ChevronRight/></button>
          <button onClick={()=>{setSupportSelectedTicketId(null);setSupportCreateOpen(false);setTab('support');}}><Headset/><span><b>Техподдержка</b><small>Помощь и история обращений</small></span>{supportUnread && <i className="support-unread-dot" aria-label="Есть непрочитанный ответ"/>}<ChevronRight/></button>
          <button onClick={()=>setTab('notifications')}><Bell/><span><b>Уведомления</b></span>{unreadNoteCount > 0 && <span className="notification-count" aria-label={`Непрочитанных уведомлений: ${unreadNoteCount}`}>{unreadNoteCount > 99 ? '99+' : unreadNoteCount}</span>}<ChevronRight/></button>
          {isStaff && <button onClick={()=>{setTab('admin');loadAdmin().catch(e=>notify(e.message));}}><LayoutDashboard/><span><b>Панель управления</b></span><ChevronRight/></button>}
        </div>
      </>}
    </>
  );

  const renderProfileSubpage = (page, title, subtitle, content) => (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title={title} subtitle={subtitle}/>
      {!initData ? <TelegramGate/> : content}
    </>
  );

  const renderMyPublications = () => renderProfileSubpage(
    'publications', 'Мои публикации', 'Нажми на публикацию, чтобы открыть её статистику.',
    <div className="my-pubs">{myCommunities.length ? myCommunities.map((item)=><button className="my-pub my-pub-button" key={item.id} onClick={()=>openPublication(item)}><div className="my-pub-main"><b>{item.title}</b><small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'} · {fmt(item.votes)} голосов</small>{item.edit_status === 'pending' && <small className="edit-status-note">Изменения профиля на модерации</small>}{item.edit_status === 'rejected' && <small className="edit-status-note edit-status-rejected">Последняя редакция отклонена</small>}</div><span className={'status status-' + item.status}>{STATUS[item.status]?.[0] || item.status}</span><ChevronRight className="my-pub-chevron" size={17}/></button>) : <EmptyState text="У тебя пока нет публикаций."/>}</div>
  );

  const renderPublicationDetail = () => {
    const points = publicationStats?.daily_clicks || [];
    const maxClicks = Math.max(1, ...points.map((point) => Number(point.clicks || 0)));
    const totalPeriodClicks = points.reduce((sum, point) => sum + Number(point.clicks || 0), 0);
    const status = STATUS[selectedPublication?.status]?.[0] || selectedPublication?.status || 'Публикация';
    return (
      <div className="pub-analytics-page">
        <div className="pub-analytics-topline">
          <button className="pub-back-link" onClick={() => setTab('profile-publications')}><ArrowLeft size={17}/> <span>Мои публикации</span></button>
          <span className="pub-topline-label">АНАЛИТИКА</span>
        </div>
        {!initData ? <TelegramGate/> : publicationStatsLoading ? (
          <div className="pub-analytics-loading"><LoaderCircle className="spin" size={23}/><span>Собираем статистику</span></div>
        ) : publicationStats ? <>
          <section className="pub-hero">
            <div className="pub-hero-glow"/>
            <div className="pub-identity">
              <div className="pub-channel-avatar">{avatarUrl(selectedPublication || {}) ? <img src={avatarUrl(selectedPublication)} alt=""/> : (selectedPublication?.title || '?').slice(0,1).toUpperCase()}</div>
              <div className="pub-identity-copy">
                <span className="pub-eyebrow">СТАТИСТИКА КАНАЛА</span>
                <h1>{selectedPublication?.title || 'Публикация'}</h1>
                <div className="pub-identity-meta"><span>{selectedPublication?.username ? `@${selectedPublication.username}` : 'Telegram-сообщество'}</span><i/> <span>{status}</span></div>
              </div>
              <button className="pub-telegram-link" onClick={() => openTelegram(selectedPublication?.username)}>Открыть <ExternalLink size={14}/></button>
            </div>
            <div className="pub-hero-divider"/>
            <div className="pub-traffic-stats">
              <div className="pub-traffic-stat pub-traffic-stat-featured"><span>Переходы сегодня</span><strong>{fmt(publicationStats.clicks_today)}</strong><small>За текущий день</small></div>
              <div className="pub-traffic-stat"><span>За 7 дней</span><strong>{fmt(publicationStats.clicks_week)}</strong><small>Последняя неделя</small></div>
              <div className="pub-traffic-stat"><span>За всё время</span><strong>{fmt(publicationStats.clicks_all)}</strong><small>С момента публикации</small></div>
            </div>
          </section>

          {selectedPublication?.status === 'approved' && <section className="pub-edit-card">
            <div><b>Промопост в Telegram</b><p>Расскажи подписчикам о своём сообществе в Bendor-X. Можно создать публикацию в любой момент.</p></div>
            <button className="approve-button" onClick={() => openPromoPostForCommunity(selectedPublication)}><Send size={15}/> Создать промопост</button>
          </section>}
          {selectedPublication?.status === 'approved' && <section className="pub-edit-card">
            <div><b>Управление профилем</b><p>{selectedPublication.edit_status === 'pending' ? 'Изменения уже отправлены и ожидают проверки. Пока в каталоге отображается прежняя версия.' : selectedPublication.edit_status === 'rejected' ? 'Последние изменения отклонены: ' + (selectedPublication.edit_reason || 'причина не указана') : 'Исправь название, описание, категории или фотографию сообщества.'}</p></div>
            <button className="secondary-button" disabled={selectedPublication.edit_status === 'pending'} onClick={() => openEditPublication(selectedPublication)}><Pencil size={15}/> {selectedPublication.edit_status === 'pending' ? 'На модерации' : 'Редактировать профиль'}</button>
          </section>}
          <section className="pub-chart-card">
            <div className="pub-section-heading">
              <div><span className="pub-eyebrow">ДИНАМИКА</span><h2>Переходы по дням</h2><p>Как менялся интерес к публикации</p></div>
              <div className="pub-chart-period"><span className="pub-chart-dot"/>14 дней</div>
            </div>
            {points.length ? (
              <div className="pub-chart-wrap">
                <div className="pub-chart-grid"><span>{fmt(maxClicks)}</span><span>{fmt(Math.round(maxClicks / 2))}</span><span>0</span></div>
                <div className="pub-chart-bars">
                  {points.map((point) => {
                    const count = Number(point.clicks || 0);
                    const height = count > 0 ? Math.max(7, count / maxClicks * 100) : 2;
                    return <div className="pub-chart-column" key={point.date} title={`${new Date(`${point.date}T00:00:00`).toLocaleDateString('ru-RU')}: ${fmt(count)} переходов`}>
                      <span className="pub-chart-value">{count ? fmt(count) : ''}</span>
                      <div className="pub-chart-bar-area"><div className={`pub-chart-bar ${count ? 'has-value' : ''}`} style={{height:`${height}%`}}/></div>
                      <span className="pub-chart-date">{new Date(`${point.date}T00:00:00`).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})}</span>
                    </div>;
                  })}
                </div>
              </div>
            ) : <div className="pub-chart-empty">История переходов появится здесь, когда пользователи начнут открывать канал через BendorX.</div>}
            <div className="pub-chart-footer"><span>Всего за отображаемый период</span><strong>{fmt(totalPeriodClicks)} переходов</strong></div>
          </section>

          <section className="pub-votes-card">
            <div className="pub-votes-icon"><ThumbsUp size={19}/></div>
            <div className="pub-votes-copy"><span className="pub-eyebrow">РЕАКЦИЯ АУДИТОРИИ</span><h2>Голоса</h2><p>Поддержка пользователей BendorX</p></div>
            <div className="pub-vote-number"><strong>{fmt(publicationStats.votes_today)}</strong><span>Сегодня</span></div>
            <div className="pub-votes-divider"/>
            <div className="pub-vote-number"><strong>{fmt(publicationStats.votes_all)}</strong><span>Всего</span></div>
          </section>
          <p className="pub-analytics-footnote">Переход учитывается при открытии Telegram через карточку публикации в BendorX. В статистике голосов показаны действующие голоса.</p>
        </> : <div className="pub-chart-empty">Не удалось загрузить статистику. Вернись к публикациям и попробуй ещё раз.</div>}
      </div>
    );
  };

  const renderMyVotes = () => renderProfileSubpage(
    'votes', 'Мои голосования', 'Сообщества, за которые ты отдавал голос.',
    <div className="community-list">{votedCommunities.length ? votedCommunities.map((item)=><CommunityCard key={item.id} item={item} compact/>) : <EmptyState text="Ты ещё не голосовал за сообщества."/>}</div>
  );

  const renderMyFavorites = () => renderProfileSubpage(
    'favorites', 'Избранное', 'Сохранённые сообщества.',
    <div className="community-list">{favCommunities.length ? favCommunities.map((item)=><CommunityCard key={item.id} item={item} compact/>) : <EmptyState text="В избранном пока пусто. Сохраняй понравившиеся сообщества закладкой."/>}</div>
  );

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
    <>
      <PageHeader title="Центр уведомлений" subtitle="Новости о статусах твоих публикаций и действиях модерации." action={<button className="icon-button notes-trash-trigger" aria-label="Удалить все уведомления" title="Удалить все уведомления" disabled={notesDeleting || !unreadNotes.length} onClick={deleteAllNotes}>{notesDeleting ? <LoaderCircle className="spin" size={20}/> : <Trash2 size={20}/>}</button>}/>
      {!initData ? <TelegramGate/> : <div className="notifications-page">
        <div className="notes-list">{unreadNotes.length ? unreadNotes.map((note,index)=><div className={`note-card ${note.read_at ? 'is-read' : ''}`} key={note.id || `${note.at}-${index}`}><Bell size={16}/><div><b>{note.title}</b><p>{note.body}</p><small>{note.at ? new Date(note.at).toLocaleString('ru-RU') : ''}{note.read_at ? ' · Прочитано' : ''}</small></div></div>) : <EmptyState text="Уведомлений пока нет."/>}</div>
      </div>}
    </>
  );

  const supportStatusLabel = (status) => ({
    open: 'Ожидает ответа', in_progress: 'В работе', waiting_user: 'Нужен ваш ответ',
    resolved: 'Решено', closed: 'Закрыто',
  }[status] || 'Открыто');
  const supportCategoryLabel = (category) => ({
    account: 'Аккаунт и вход', community: 'Сообщества и публикации',
    payments: 'Оплата и продвижение', technical: 'Техническая проблема', other: 'Другое',
  }[category] || 'Другое');

  const renderSupport = () => {
    const selected = supportTickets.find((ticket) => Number(ticket.id) === Number(supportSelectedTicketId));
    return (
      <>
        <PageHeader eyebrow="ПОМОЩЬ И ПОДДЕРЖКА" title="Техподдержка" subtitle="Задайте вопрос команде Bendor-X и следите за ответами здесь."/>
        {!initData ? <TelegramGate/> : <div className="support-page">
          {selected ? <>
            <button className="pub-back-link support-back-link" onClick={() => { setSupportSelectedTicketId(null); setSupportReplyDraft(''); }}><ArrowLeft size={16}/> Все обращения</button>
            <section className="support-ticket-hero">
              <div><span className="support-ticket-number">ОБРАЩЕНИЕ №{selected.id}</span><h2>{selected.subject}</h2><p>{supportCategoryLabel(selected.category)}</p></div>
              <span className={'support-status support-status-' + selected.status}>{supportStatusLabel(selected.status)}</span>
            </section>
            <div className="support-conversation">
              {(selected.messages || []).map((message) => <article className={'support-message ' + (message.sender_role === 'staff' ? 'support-message-staff' : 'support-message-user')} key={message.id}>
                <div className="support-message-meta"><b>{message.sender_role === 'staff' ? 'Техподдержка Bendor-X' : 'Вы'}</b><time>{message.created_at ? new Date(message.created_at).toLocaleString('ru-RU') : ''}</time></div>
                <p>{message.body}</p>
              </article>)}
            </div>
            {['resolved','closed'].includes(selected.status) && <div className="support-resolved-note">Обращение отмечено как решённое. Если вопрос остался, отправьте новое сообщение — мы откроем обращение повторно.</div>}
            <form className="support-reply-form" onSubmit={replySupportTicket}>
              <textarea value={supportReplyDraft} onChange={(e)=>setSupportReplyDraft(e.target.value)} rows={3} maxLength={4000} placeholder="Напишите сообщение или уточнение…"/>
              <div><small>{supportReplyDraft.length}/4000</small><button className="primary-button" type="submit" disabled={supportSending || supportReplyDraft.trim().length < 2}>{supportSending ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Отправить</button></div>
            </form>
          </> : <>
            <div className="support-intro-card"><span className="support-intro-icon"><Headset size={22}/></span><div><b>Мы на связи</b><p>Опишите проблему или задайте вопрос. Ответ команды появится в этом разделе, а о новом ответе мы дополнительно уведомим Вас.</p></div></div>
            <button className="support-new-button" onClick={()=>setSupportCreateOpen(!supportCreateOpen)}><Plus size={17}/>{supportCreateOpen ? 'Скрыть форму' : 'Создать обращение'}</button>
            {supportCreateOpen && <form className="support-create-form" onSubmit={createSupportTicket}>
              <label>Тема обращения</label>
              <input value={supportSubject} onChange={(e)=>setSupportSubject(e.target.value)} maxLength={120} placeholder="Например: не открывается профиль" required minLength={4}/>
              <label>Категория</label>
              <select value={supportCategory} onChange={(e)=>setSupportCategory(e.target.value)}>
                <option value="technical">Техническая проблема</option><option value="account">Аккаунт и вход</option><option value="community">Сообщества и публикации</option><option value="payments">Оплата и продвижение</option><option value="other">Другое</option>
              </select>
              <label>Проблема</label>
              <textarea value={supportMessage} onChange={(e)=>setSupportMessage(e.target.value)} rows={5} maxLength={4000} placeholder="Опишите проблему" required minLength={10}/>
              <div className="support-form-footer"><small>{supportMessage.length}/4000</small><button className="primary-button" type="submit" disabled={supportSending || supportSubject.trim().length < 4 || supportMessage.trim().length < 10}>{supportSending ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Отправить обращение</button></div>
            </form>}
            <div className="support-list-heading"><h2>Мои обращения</h2><button className="text-action" onClick={()=>loadSupportTickets().catch(err=>notify(err.message))}><RefreshCw size={14}/> Обновить</button></div>
            {supportLoading ? <div className="loading-state"><LoaderCircle className="spin" size={22}/> Загружаем обращения…</div>
              : supportTickets.length ? <div className="support-ticket-list">{supportTickets.map((ticket)=><button type="button" className="support-ticket-row" key={ticket.id} onClick={()=>openSupportTicket(ticket.id)}>
                <span className="support-ticket-row-main"><b>{ticket.subject}</b><small>№{ticket.id} · {supportCategoryLabel(ticket.category)} · {new Date(ticket.updated_at || ticket.created_at).toLocaleDateString('ru-RU')}</small></span>
                <span className={'support-status support-status-' + ticket.status}>{supportStatusLabel(ticket.status)}</span><ChevronRight size={17}/>
              </button>)}</div> : <EmptyState text="Пока обращений нет. Если нужна помощь, создай первое обращение."/>}
          </>}
        </div>}
      </>
    );
  };

  const renderAdmin = () => (
    <>
      <PageHeader eyebrow="УПРАВЛЕНИЕ ПЛАТФОРМОЙ" title="Панель управления" subtitle="Управление платформой, персоналом, публикациями и заявками." action={<button className="icon-button" onClick={()=>loadAdmin().catch(e=>notify(e.message))}><RefreshCw size={17}/></button>}/>
      {!initData ? <TelegramGate/> : !isStaff ? <EmptyState text="У этой учётной записи нет доступа к панели управления."/> : <div className="admin-page">
        <div className="metric-grid admin-metrics">{[['Пользователи',stats?.users],['Онлайн 24 ч.',stats?.active24h],['На модерации',stats?.pending],['Голосов',stats?.votes]].map(([label,value])=><div className="admin-stat" key={label}><b>{fmt(value)}</b><small>{label}</small></div>)}</div>
        <button type="button" className="admin-support-launch" onClick={()=>{setSupportAdminOpen(true);loadAdmin().catch(err=>notify(err.message));}}>
          <span className="admin-support-launch-icon"><Headset size={20}/></span>
          <span><b>Техподдержка</b><small>Обращения пользователей и история переписок</small></span>
          {supportAdminUnread && <i className="support-unread-dot" aria-label="Есть непрочитанные сообщения"/>}
          <ChevronRight size={18}/>
        </button>
        {["master_admin", "admin"].includes(me?.role) && <button type="button" className="admin-support-launch promotion-admin-launch" onClick={()=>{setPromotionAdminOpen(true);setPromotionAdminAddOpen(false);loadPromotionAdmin().catch(e=>notify(e.message));}}>
          <span className="admin-support-launch-icon"><LayoutDashboard size={20}/></span>
          <span><b>Управление баннерами</b><small>{promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).length} из 5 рекламных мест занято</small></span>
          <ChevronRight size={18}/>
        </button>}
        {promotionAdminOpen && ["master_admin", "admin"].includes(me?.role) && <div className="promotion-admin-screen">
          <div className="promotion-admin-screen-head">
            <button type="button" className="secondary-button" onClick={()=>{setPromotionAdminOpen(false);setPromotionAdminAddOpen(false);setPromotionAdminSelected(null);}}><ArrowLeft size={16}/> Назад</button>
            <div><h2>Управление баннерами</h2><p>{promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).length} из 5 мест занято</p></div>
            <button type="button" className="icon-button" onClick={()=>loadPromotionAdmin().catch(e=>notify(e.message))}><RefreshCw size={17}/></button>
          </div>
          {promotionAdminAddOpen && <div className="promotion-admin-composer">
            <div><b>Добавить рекламу</b><small>Выберите одобренное сообщество и срок размещения</small></div>
            <div className="promotion-admin-community-picker">
              <input className="promotion-select" type="search" value={promotionAdminCommunityQuery} onChange={e=>setPromotionAdminCommunityQuery(e.target.value)} placeholder="Поиск по названию или @username…" aria-label="Поиск сообщества для баннера"/>
              <div className="promotion-admin-community-results">
                {adminItems.filter(item=>{
                  if(item.status!=="approved"||item.deleted_at) return false;
                  const needle=promotionAdminCommunityQuery.trim().toLocaleLowerCase('ru').replace(/^@/,'');
                  return !needle || [item.title,item.username,item.link].some(value=>String(value||'').toLocaleLowerCase('ru').includes(needle));
                }).slice(0,100).map(item=><button type="button" key={item.id} className={String(promotionAdminCommunityId)===String(item.id)?"selected":""} onClick={()=>setPromotionAdminCommunityId(String(item.id))}>
                  <span>{item.title}</span><small>{item.username ? '@'+item.username : 'Без username'}</small>{String(promotionAdminCommunityId)===String(item.id) && <Check size={15}/>}
                </button>)}
                {!adminItems.some(item=>{
                  if(item.status!=="approved"||item.deleted_at) return false;
                  const needle=promotionAdminCommunityQuery.trim().toLocaleLowerCase('ru').replace(/^@/,'');
                  return !needle || [item.title,item.username,item.link].some(value=>String(value||'').toLocaleLowerCase('ru').includes(needle));
                }) && <p className="promotion-admin-community-empty">Сообщества не найдены.</p>}
              </div>
              {promotionAdminCommunityId && <small className="promotion-admin-community-selected">Выбрано: {adminItems.find(item=>String(item.id)===String(promotionAdminCommunityId))?.title || 'Сообщество'}</small>}
            </div>
            <select className="promotion-select" value={promotionAdminDuration} onChange={e=>setPromotionAdminDuration(e.target.value)}>
              <option value="1">1 день</option><option value="3">3 дня</option><option value="7">7 дней</option><option value="0">Навсегда</option>
            </select>
            <label className="promotion-admin-replacement-option">
              <input type="checkbox" checked={promotionAdminAllowReplacement} onChange={e=>setPromotionAdminAllowReplacement(e.target.checked)}/>
              <span><b>Разрешить временное замещение платной рекламой</b><small>Если все пять мест заняты, платный баннер сможет временно занять это место. После окончания или снятия рекламы Ваш баннер вернётся обратно.</small></span>
            </label>
            <div className="promotion-admin-composer-actions">
              <button type="button" className="secondary-button" onClick={()=>setPromotionAdminAddOpen(false)}>Отмена</button>
              <button type="button" className="primary-button" disabled={promotionAdminSaving||!promotionAdminCommunityId||promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).length>=5} onClick={async()=>{if(await createAdminPromotion())setPromotionAdminAddOpen(false);}}>{promotionAdminSaving?"Добавление…":"Добавить баннер"}</button>
            </div>
          </div>}
          <div className="promotion-admin-slots">
            {Array.from({length:5},(_,index)=>{
              const slot=index+1;
              const activeRows=promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).sort((a,b)=>(Number(a.slot_number)||999)-(Number(b.slot_number)||999));
              const row=activeRows.find(item=>Number(item.slot_number)===slot)||(!activeRows.some(item=>Number(item.slot_number)>0)&&activeRows[index])||null;
              if(!row) return <button type="button" className="promotion-admin-slot promotion-admin-slot-empty" key={slot} onClick={()=>{setPromotionAdminAddOpen(true);setPromotionAdminCommunityId("");setPromotionAdminCommunityQuery("");}}>
                <span className="promotion-admin-slot-plus"><Plus size={27}/></span><b>Место {slot}</b><small>Добавить рекламу</small>
              </button>;
              const title=row.community?.title||row.channel_title||"Сообщество";
              const end=row.ends_at?new Date(row.ends_at):null;
              const remaining=end?Math.max(0,end.getTime()-Date.now()):null;
              return <button type="button" className="promotion-admin-slot promotion-admin-slot-filled" key={slot} onClick={()=>openPromotionAdminDetail(row)}>
                <span className="promotion-admin-slot-image">{row.community?.avatar_path?<img src={avatarUrl(row.community)} alt=""/>:<b>{title.slice(0,1).toUpperCase()}</b>}</span>
                <span className="promotion-admin-slot-number">МЕСТО {slot}</span>
                <strong>{title}</strong>
                <small>{row.status==="pending"?"Ожидает оплаты · ":""}{row.duration_days===0?"Навсегда":(row.duration_days||"—")+" дн."} · {end?"до "+end.toLocaleDateString("ru-RU"):"без срока"}</small>
                <span className="promotion-admin-slot-clicks">Переходы: {fmt(row.community?.clicks||0)}</span>
              </button>;
            })}
          </div>
          {promotionAdminRows.some(row=>!["active","pending"].includes(row.status)) && <div className="promotion-admin-history">
            <h3>История и временные замещения</h3>
            {promotionAdminRows.filter(row=>!["active","pending"].includes(row.status)).map(row=><button type="button" key={row.id} onClick={()=>openPromotionAdminDetail(row)}><span>{row.community?.title||row.channel_title||"Сообщество"}</span><small>{row.status==="preempted"?"Временно замещён":row.status==="expired"?"Завершено":"Снято"}</small></button>)}
          </div>}
          {promotionAdminSelected && <div className="modal-backdrop promotion-admin-detail-backdrop" onClick={()=>{if(!promotionAdminConfirm&&!promotionAdminConfirming)setPromotionAdminSelected(null);}}><section className={`detail-modal promotion-modal promotion-admin-manage-modal card-theme-${CARD_THEMES.some(theme=>theme.id===promotionAdminSelected.community?.card_theme)?promotionAdminSelected.community.card_theme:"default"} ${avatarUrl(promotionAdminSelected.community||{})?"detail-modal-art":""}`} style={avatarUrl(promotionAdminSelected.community||{})?{"--community-art":`url("${avatarUrl(promotionAdminSelected.community||{})}")`}:undefined} onClick={e=>e.stopPropagation()}>
            <button className="modal-close" disabled={promotionAdminConfirming} onClick={()=>setPromotionAdminSelected(null)}><X size={18}/></button>
            <div className="detail-modal-scroll promotion-admin-manage-scroll">
            <div className="detail-avatar">{avatarUrl(promotionAdminSelected.community||{})?<img src={avatarUrl(promotionAdminSelected.community||{})} alt=""/>:(promotionAdminSelected.community?.title||promotionAdminSelected.channel_title||"?").slice(0,1).toUpperCase()}</div>
            <div className="eyebrow">{promotionAdminSelected.community?categoryNames(promotionAdminSelected.community):"РЕКЛАМНОЕ РАЗМЕЩЕНИЕ"}</div>
            <h2>{promotionAdminSelected.community?.title||promotionAdminSelected.channel_title||"Баннер"}</h2>
            {promotionAdminSelected.community?.username&&<p className="detail-username">@{promotionAdminSelected.community.username}</p>}
            {promotionAdminSelected.community?.description&&<p>{promotionAdminSelected.community.description}</p>}
            <div className="detail-stats"><Metric icon={Trophy} value={fmt(promotionAdminSelected.community?.rank)} label="Место"/><Metric icon={ThumbsUp} value={fmt(promotionAdminSelected.community?.votes)} label="Голоса"/><Metric icon={Flame} value={fmt(promotionAdminSelected.community?.clicks)} label="Переходы"/></div>
            <div className="eyebrow">УПРАВЛЕНИЕ РАЗМЕЩЕНИЕМ</div>
            <div className="promotion-admin-summary">
              <span className={promotionAdminSelected.status==="active"?"is-active":"is-inactive"}>{promotionAdminSelected.status==="active"?"Активен":promotionAdminSelected.status==="pending"?"Ожидает оплаты":promotionAdminSelected.status==="preempted"?"Временно замещён":promotionAdminSelected.status==="expired"?"Завершён":"Снят"}</span>
              <span>Переходы: {fmt(promotionAdminSelected.community?.clicks||0)}</span>
            </div>
            {promotionAdminSelected.status==="preempted" && <div className="promotion-admin-preempted-note">Этот баннер временно заменён платной рекламой. После окончания или снятия платного размещения он автоматически вернётся в слот № {promotionAdminSelected.return_slot_number||"—"}. Срок собственного размещения на это время приостановлен.</div>}
            {promotionAdminSelected.status==="active" && promotionAdminSelected.allow_paid_replacement && <div className="promotion-admin-preempted-note">Для этого баннера разрешено временное замещение платной рекламой, если все места заняты.</div>}
            <div className="promotion-admin-dates">
              <div><small>Начало размещения</small><b>{promotionAdminSelected.starts_at?new Date(promotionAdminSelected.starts_at).toLocaleString("ru-RU"):"—"}</b></div>
              <div><small>Текущая дата окончания</small><b>{promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).toLocaleString("ru-RU"):"Без срока"}</b></div>
              {promotionAdminSelected.status==="active" && promotionAdminSelected.ends_at && <div><small>Осталось сейчас</small><b>{Math.max(0,Math.ceil((new Date(promotionAdminSelected.ends_at).getTime()-Date.now())/86400000))} дн.</b></div>}
            </div>
            {promotionAdminSelected.status==="active" && <>
              <label>Корректировка срока</label>
              <div className="promotion-admin-adjust">
                <button type="button" aria-label="Убавить один день" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v-1)}>−1</button>
                <div><b>{promotionAdminDayDelta>0?"+":""}{promotionAdminDayDelta} дн.</b><small>Изменение к текущей дате окончания</small></div>
                <button type="button" aria-label="Добавить один день" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v+1)}>+1</button>
              </div>
              <div className="promotion-admin-quick-adjust">
                <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v-7)}>−7 дней</button>
                <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v-3)}>−3 дня</button>
                <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v+3)}>+3 дня</button>
                <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v+7)}>+7 дней</button>
              </div>
              <label htmlFor="promotion-admin-custom-days">Своя корректировка, дней</label>
              <input id="promotion-admin-custom-days" className="promotion-select" type="number" min="-3650" max="3650" step="1" disabled={promotionAdminForeverDraft} value={promotionAdminDayDelta} onChange={e=>setPromotionAdminDayDelta(Math.max(-3650,Math.min(3650,Number(e.target.value)||0)))}/>
              {promotionAdminForeverDraft ? <div className="promotion-admin-forever-box">
                <b>Размещение без срока окончания</b>
                <small>Чтобы вернуть ограниченный срок, выключите этот режим и задайте количество дней.</small>
                <label>Новый срок после отключения «Навсегда»</label>
                <input className="promotion-select" type="number" min="1" max="3650" value={promotionAdminFiniteDays} onChange={e=>setPromotionAdminFiniteDays(Math.max(1,Math.min(3650,Number(e.target.value)||1)))}/>
              </div> : <div className="promotion-admin-preview">
                <small>Новая дата окончания</small>
                <b>{new Date((promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).getTime():Date.now()+promotionAdminFiniteDays*86400000)+promotionAdminDayDelta*86400000).toLocaleString("ru-RU")}</b>
                <small>После изменения останется: {Math.max(0,Math.ceil(((promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).getTime():Date.now())+promotionAdminDayDelta*86400000-Date.now())/86400000))} дн.</small>
              </div>}
              <button type="button" className={promotionAdminForeverDraft?"secondary-button full":"text-action promotion-admin-forever-toggle"} onClick={()=>{setPromotionAdminForeverDraft(v=>!v);setPromotionAdminDayDelta(0);}}>{promotionAdminForeverDraft?"Вернуть ограниченный срок":"Сделать навсегда"}</button>
              <button type="button" className="primary-button full promotion-admin-save" disabled={promotionAdminConfirming||(!promotionAdminForeverDraft&&promotionAdminDayDelta===0&&Boolean(promotionAdminSelected.ends_at))||(promotionAdminForeverDraft&&Number(promotionAdminSelected.duration_days)===0&&!promotionAdminSelected.ends_at)} onClick={()=>setPromotionAdminConfirm({type:"save",title:"Сохранить изменения срока?",detail:promotionAdminForeverDraft?"Размещение станет бессрочным.":"Дата окончания изменится на "+new Date((promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).getTime():Date.now()+promotionAdminFiniteDays*86400000)+promotionAdminDayDelta*86400000).toLocaleString("ru-RU")+"."})}>Сохранить изменения</button>
              <button type="button" className="secondary-button full promotion-admin-remove" onClick={()=>setPromotionAdminConfirm({type:"remove",title:"Снять баннер с главной?",detail:"Баннер исчезнет из карусели, рекламное место освободится, а запись размещения будет удалена."})}>Снять с главной и удалить</button>
            </>}
            {promotionAdminSelected.status==="preempted" && <button type="button" className="secondary-button full promotion-admin-remove" onClick={()=>setPromotionAdminConfirm({type:"remove",title:"Удалить временно замещённый баннер?",detail:"Баннер больше не вернётся на главную после завершения платной рекламы."})}>Удалить баннер</button>}
            </div>
            {promotionAdminConfirm && <div className="promotion-admin-confirm-backdrop"><div className="promotion-admin-confirm">
              <div className="eyebrow">ПОДТВЕРЖДЕНИЕ ДЕЙСТВИЯ</div>
              <h3>{promotionAdminConfirm.title}</h3>
              <p>{promotionAdminConfirm.detail}</p>
              <div><button type="button" className="secondary-button" disabled={promotionAdminConfirming} onClick={()=>setPromotionAdminConfirm(null)}>Отмена</button><button type="button" className="primary-button" disabled={promotionAdminConfirming} onClick={confirmPromotionAdminAction}>{promotionAdminConfirming?"Выполняем…":promotionAdminConfirm.type==="remove"?"Да, снять и удалить":"Подтвердить"}</button></div>
            </div></div>}
          </section></div>}
        </div>}
        {me?.role === 'master_admin' && <section className="staff-management">
          <div className="section-head"><div><h3>Управление персоналом</h3><p className="staff-caption">Назначай администраторов и модераторов по Telegram ID или username.</p></div><button className="text-action" onClick={()=>loadStaff().catch(e=>notify(e.message))}>Обновить</button></div>
          <div className="staff-search-row">
            <input value={staffQuery} onChange={e=>setStaffQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')searchStaff();}} placeholder="Telegram ID или @username"/>
            <button className="primary-button" disabled={staffLoading} onClick={searchStaff}><Search size={15}/> Найти</button>
          </div>
          {staffResult && <div className="staff-person staff-search-result">
            <div className="staff-person-info"><b>{staffResult.name || 'Пользователь Telegram'}</b><small>{staffResult.username ? '@'+staffResult.username+' · ' : ''}ID: {staffResult.tid}</small><span className="role-pill">Текущая роль: {staffResult.role}</span></div>
            {staffResult.role !== 'master_admin' && <div className="staff-actions">
              <button disabled={staffSaving} onClick={()=>changeStaffRole(staffResult,'admin')}>Админ</button>
              <button disabled={staffSaving} onClick={()=>changeStaffRole(staffResult,'moderator')}>Модератор</button>
              <button className="staff-remove" disabled={staffSaving || staffResult.role==='user'} onClick={()=>changeStaffRole(staffResult,'user')}>Снять роль</button>
            </div>}
          </div>}
          <div className="section-head staff-list-heading"><h3>Действующие администраторы и модераторы</h3><span className="staff-count">{staffMembers.length}</span></div>
          {staffLoading && !staffMembers.length ? <div className="staff-empty">Загрузка списка…</div> : staffMembers.length ? staffMembers.map(person=><div className="staff-person" key={person.tid}>
            <div className="staff-person-info"><b>{person.name || 'Пользователь Telegram'}</b><small>{person.username ? '@'+person.username+' · ' : ''}ID: {person.tid}</small><span className={`staff-role role-${person.role}`}>{person.role==='master_admin'?'Главный администратор':person.role==='admin'?'Администратор':'Модератор'}</span></div>
            {person.role !== 'master_admin' && <div className="staff-actions"><button disabled={staffSaving} onClick={()=>changeStaffRole(person,person.role==='admin'?'moderator':'admin')}>{person.role==='admin'?'В модераторы':'В админы'}</button><button className="staff-remove" disabled={staffSaving} onClick={()=>changeStaffRole(person,'user')}>Снять</button></div>}
          </div>) : <div className="staff-empty">Пока нет назначенных сотрудников.</div>}
          <p className="staff-footnote">Поиск работает среди пользователей, которые хотя бы раз открывали Bendor-X. Главный администратор защищён от изменения роли.</p>
        </section>}
        <div className="section-head"><h3>Очередь модерации</h3><button className="text-action" onClick={()=>loadAdmin()}>Обновить</button></div>
        {queue.length?queue.map(item=><article className={`queue-item ${item.type === 'report' ? 'queue-item-report' : ''}`} key={item.type + '-' + item.id}>
          <button className="queue-item-open" onClick={()=>{setReportReviewComment('');setSelectedQueueItem(item);}}>
            <span className="queue-item-topline"><b>{item.type === 'report' ? `Жалоба: ${item.title}` : item.title}</b><span className={`status ${item.type === 'report' ? 'status-report' : 'status-pending'}`}>{item.type === 'report' ? 'Жалоба' : item.type === 'edit' ? 'Изменение профиля' : 'Новая заявка'}</span></span>
            <small>{item.type === 'report' ? `@{item.username || 'ссылка не указана'} · ${item.category_label || item.category} · ${item.reporter || 'Пользователь Telegram'}` : `@${item.username || 'ссылка не указана'} · ${item.category || 'Без категории'} · ${item.owner || 'Пользователь Telegram'}`}</small>
            <p>{item.type === 'report' ? (item.report_description || 'Пользователь сообщил о нарушении в сообществе.') : item.type === 'edit' ? 'Владелец обновил данные опубликованного сообщества.' : (item.description || 'Описание не добавлено.')}</p>
            <span className="queue-open-hint">{item.type === 'report' ? 'Открыть жалобу' : 'Открыть подробности заявки'} <ChevronRight size={15}/></span>
          </button>
          {item.type !== 'report' && <div className="queue-actions">{canModerate && <><button className="approve-button" onClick={()=>item.type === 'edit' ? moderateEdit(item,'approved') : moderate(item,'approved')}><Check size={15}/> Одобрить</button><button className="reject-button" onClick={()=>{setSelectedQueueItem(null);setRejecting(item);setRejectReason('');}}><X size={15}/> Отклонить</button></>}</div>}
        </article>):<EmptyState text="Очередь модерации пуста."/>}
        {canManage && <section className="admin-communities-section">
          <div className="section-head"><div><h3>Сообщества</h3><p className="staff-caption">Удалённые сообщества остаются в архиве и резервируют ссылку. Повторная подача станет возможна только после окончательного удаления.</p></div><button className="text-action" onClick={()=>loadAdmin().catch(e=>notify(e.message))}>Обновить</button></div>
          <div className="admin-community-tabs">
            {[
              ['active','Активные',adminCommunityCounts.active],
              ['frozen','Замороженные',adminCommunityCounts.frozen],
              ['deleted','Удалённые',adminCommunityCounts.deleted],
            ].map(([id,label,count])=><button key={id} className={adminCommunityTab===id?'active':''} onClick={()=>setAdminCommunityTab(id)}>{label}<span>{count}</span></button>)}
          </div>
          <div className="staff-search-row admin-community-search"><Search size={17}/><input value={adminCommunityQuery} onChange={e=>setAdminCommunityQuery(e.target.value)} placeholder="Найти по названию или @username…"/>{adminCommunityQuery && <button className="text-action" onClick={()=>setAdminCommunityQuery('')}>Сбросить</button>}</div>
          {filteredAdminItems.length ? filteredAdminItems.map(item=>{
            const isDeleted = Boolean(item.deleted_at) || item.status === 'deleted';
            const isFrozen = !isDeleted && item.status === 'frozen';
            return <div className={`my-pub admin-community-row ${isFrozen || isDeleted ? 'admin-community-priority' : ''}`} key={item.id} role="group" tabIndex={0} aria-label={`Карточка сообщества: ${item.title}. Нажмите, чтобы открыть.`} onClick={()=>openAdminCommunity(item)} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openAdminCommunity(item);}}}>
              <button type="button" className="admin-community-open" aria-label={`Открыть панель сообщества: ${item.title}`}>
                {avatarUrl(item) ? <img className="admin-community-avatar" src={avatarUrl(item)} alt=""/> : <span className="admin-community-avatar admin-community-avatar-fallback">{(item.title || '?').slice(0,1).toUpperCase()}</span>}
                <span className="admin-community-info"><b>{item.title}</b><small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'} · <span className={`status status-${item.status}`}>{STATUS[item.status]?.[0] || item.status}</span>{item.owner_verified && <> · <span className="status status-approved">Подтверждено</span></>}</small>
                {(item.admin_action_reason || item.admin_action_at) && <small className="admin-community-reason">{item.admin_action_reason ? `Причина: ${item.admin_action_reason}` : ''}{item.admin_action_at ? ` · ${new Date(item.admin_action_at).toLocaleString('ru-RU')}` : ''}</small>}</span>
              </button>
              <div className="admin-community-actions">
                {!isDeleted && !isFrozen && item.status === 'approved' && <button className="secondary-button" onClick={e=>{e.stopPropagation();adminFreeze(item);}}>Заморозить</button>}
                {(isFrozen || isDeleted) && <button className="approve-button" onClick={e=>{e.stopPropagation();adminRestore(item);}}>Восстановить</button>}
                {!isDeleted && <button className="icon-button danger" aria-label={`Переместить в архив: ${item.title}`} title="Переместить в удалённые" onClick={e=>{e.stopPropagation();adminDelete(item);}}><Trash2 size={16}/></button>}
                {isDeleted && <button className="icon-button danger" aria-label={`Удалить окончательно: ${item.title}`} title="Удалить окончательно" onClick={e=>{e.stopPropagation();adminPurge(item);}}><Trash2 size={16}/></button>}
              </div>
            </div>;
          }) : <EmptyState text={adminCommunityQuery ? "Ничего не найдено." : adminCommunityTab==='deleted' ? "Архив удалённых сообществ пуст." : adminCommunityTab==='frozen' ? "Замороженных сообществ нет." : "Активных сообществ нет."}/>} 
        </section>}
      </div>}
    </>
  );

  const body = tab === 'home' ? renderHome() : tab === 'catalog' ? renderCatalog() : tab === 'add' ? renderAdd() : tab === 'rating' ? renderRating() : tab === 'notifications' ? renderNotifications() : tab === 'support' ? renderSupport() : tab === 'admin' ? renderAdmin() : tab === 'profile-publications' ? renderMyPublications() : tab === 'publication-detail' ? renderPublicationDetail() : tab === 'profile-votes' ? renderMyVotes() : tab === 'profile-favorites' ? renderMyFavorites() : renderProfile();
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
      {promoPostOpen && <div className="modal-backdrop" onClick={()=>setPromoPostOpen(false)}>
        <section className="confirm-modal promo-post-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setPromoPostOpen(false)} aria-label="Закрыть"><X size={18}/></button>
          <div className="eyebrow"><Send size={13}/> ПРОДВИЖЕНИЕ СООБЩЕСТВА</div>
          {promoPostStep === 'intro' && <>
            <h2>Расскажи о своём сообществе!</h2>
            <p>Пригласи подписчиков в Bendor-X, чтобы они нашли твоё сообщество и поддержали его голосами в рейтинге.</p>
            <div className="promo-post-benefit"><b>{promoPostCommunity?.title}</b><span>Подготовим готовую публикацию и отправим её в выбранный тобой Telegram-канал или группу.</span></div>
            <div className="queue-detail-actions">
              <button className="approve-button" onClick={startPromoPost} disabled={promoPostLoading}>{promoPostLoading ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Создать пост</button>
              <button className="secondary-button" onClick={()=>setPromoPostOpen(false)}>Позже</button>
            </div>
          </>}
          {promoPostStep === 'select' && <>
            <h2>Куда опубликовать пост?</h2>
            <p>Покажем только те группы и каналы, где ты администратор, а у бота есть право публиковать сообщения.</p>
            {promoPostLoading ? <div className="connected-communities-empty"><LoaderCircle className="spin" size={18}/> Загружаем список…</div>
              : promoPostChats.length ? <div className="connected-communities-list promo-post-chat-list">
                {promoPostChats.map(chat=><button type="button" key={String(chat.chat_id)} className="connected-community-option" onClick={()=>choosePromoPostChat(chat)}>
                  <span className="connected-community-avatar">{chat.avatar_url ? <img src={chat.avatar_url} alt="" referrerPolicy="no-referrer"/> : (chat.title || (chat.kind === 'channel' ? 'К' : 'Г')).slice(0,1).toUpperCase()}</span>
                  <span className="connected-community-copy"><b>{chat.title}</b><small>{chat.kind === 'channel' ? 'Канал' : 'Группа'}{chat.username ? ' · @'+chat.username : ''}</small></span><ChevronRight size={17}/>
                </button>)}
              </div> : <div className="connected-communities-empty">Подходящих сообществ пока нет. Добавь бота в свою группу или канал и выдай ему право публиковать сообщения.</div>}
            <div className="queue-detail-actions"><button className="secondary-button" onClick={()=>setPromoPostStep('intro')}>Назад</button><button className="secondary-button" onClick={()=>setPromoPostOpen(false)}>Закрыть</button></div>
          </>}
          {promoPostStep === 'preview' && <>
            <h2>Проверь публикацию</h2>
            <p>Пост будет отправлен в выбранное сообщество. При желании измени текст перед отправкой.</p>
            <textarea className="promo-post-textarea" rows={9} maxLength={3000} value={promoPostText} onChange={e=>setPromoPostText(e.target.value)} />
            <div className="promo-post-selected">Публикация в: {promoPostChats.find(chat=>String(chat.chat_id)===promoPostChatId)?.title || 'выбранном сообществе'}</div>
            <div className="queue-detail-actions">
              <button className="secondary-button" onClick={()=>setPromoPostStep('select')}>Назад</button>
              <button className="approve-button" disabled={!promoPostText.trim() || promoPostPublishing} onClick={publishPromoPost}>{promoPostPublishing ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>} Опубликовать</button>
            </div>
          </>}
          {promoPostStep === 'done' && <>
            <h2>Пост опубликован!</h2>
            <p>Готово — публикация отправлена в выбранное Telegram-сообщество.</p>
            <div className="promo-post-benefit"><b>{promoPostResult?.chat_title || 'Публикация отправлена'}</b><span>Теперь подписчики смогут перейти в Bendor-X и поддержать твоё сообщество.</span></div>
            <div className="queue-detail-actions">
              {promoPostResult?.message_url && <a className="approve-button" href={promoPostResult.message_url} target="_blank" rel="noreferrer">Посмотреть пост <ExternalLink size={15}/></a>}
              <button className="secondary-button" onClick={()=>setPromoPostOpen(false)}>Готово</button>
            </div>
          </>}
        </section>
      </div>}
      {promotionOpen && <div className="modal-backdrop" onClick={()=>setPromotionOpen(false)}>
        <section className="promotion-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setPromotionOpen(false)} aria-label="Закрыть"><X size={18}/></button>
          <div className="eyebrow"><Star size={13}/> ПРОДВИЖЕНИЕ ЗА TELEGRAM STARS</div>
          <h2>Разместить баннер на главной</h2>
          <p className="promotion-modal-copy">'Выберите своё опубликованное сообщество и срок продвижения.'</p>
          {!initData ? <TelegramGate/> : <>
            <label>Моё сообщество</label>
            <select className="promotion-select" value={promotionCommunityId} onChange={(e)=>setPromotionCommunityId(e.target.value)}>
              <option value="">Выберите опубликованное сообщество</option>
              {myCommunities.filter(item=>item.status==='approved').map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
            <label>Срок размещения</label>
            <div className="promotion-duration-row">{[['1','1 день','50'],['3','3 дня','120'],['7','7 дней','250']].map(([value,label,price])=><button type="button" key={value} className={promotionDuration===value?'active':''} onClick={()=>setPromotionDuration(value)}><span>{label}</span><b>{price} ⭐</b></button>)}</div>
            {!myCommunities.some(item=>item.status==='approved') && <p className="promotion-modal-copy">Сначала добавьте сообщество и дождитесь одобрения модератора. После этого оно появится здесь.</p>}
            <button className="primary-button full" onClick={startPromotionPurchase} disabled={promotionPurchasing || !promotionCommunityId || !myCommunities.some(item=>Number(item.id)===Number(promotionCommunityId) && item.status==='approved')}>{promotionPurchasing ? 'Создаём счёт…' : <>Оплатить {({1:50,3:120,7:250})[Number(promotionDuration)]} <Star size={15} fill="currentColor"/></>}</button>
          </>}
        </section>
      </div>}
      {editingPublication && editDraft && <div className="modal-backdrop edit-community-backdrop" onClick={()=>!editSubmitting && setEditingPublication(null)}>
        <section className="edit-community-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" type="button" onClick={()=>setEditingPublication(null)} aria-label="Закрыть"><X size={18}/></button>
          <div className="eyebrow">РЕДАКТИРОВАНИЕ СООБЩЕСТВА</div>
          <h2>Обновить профиль</h2>
          <p className="edit-community-intro">{editingPublication.is_admin_edit ? 'Администратор может обновить профиль напрямую. Изменения сразу появятся в каталоге, а действие попадёт в историю и отчётную группу.' : 'Изменения сначала проверит модератор. До одобрения прежняя версия останется в каталоге, а голоса и рейтинг сохранятся.'}</p>
          <form onSubmit={submitCommunityEdit}>
            <label>Название сообщества</label>
            <input required maxLength={80} value={editDraft.title} onChange={(e)=>setEditDraft((current)=>({...current,title:e.target.value}))}/>
            <label>Описание</label>
            <textarea rows={4} maxLength={500} value={editDraft.description} onChange={(e)=>setEditDraft((current)=>({...current,description:e.target.value}))} placeholder="Расскажи о сообществе"/>
            <label>Ссылка на сайт <small>(необязательно, только HTTPS)</small></label>
            <input type="url" inputMode="url" value={editDraft.website_url || ''} onChange={(e)=>setEditDraft((current)=>({...current,website_url:e.target.value}))} placeholder="https://example.com"/>
            <small className="field-hint">После одобрения изменений в карточке появится кнопка «Открыть сайт».</small>
            <label>Тип сообщества</label>
            <div className="choice-row">
              <button type="button" className={editDraft.kind === 'channel' ? 'chosen' : ''} onClick={()=>setEditDraft((current)=>({...current,kind:'channel'}))}>Канал</button>
              <button type="button" className={editDraft.kind !== 'channel' ? 'chosen' : ''} onClick={()=>setEditDraft((current)=>({...current,kind:'group'}))}>Группа / чат</button>
            </div>
            <label>Категории <small>(от 1 до 3)</small></label>
            <div className="edit-category-grid">
              {categories.map((item)=><label className={'edit-category-option ' + (editDraft.category_ids.includes(Number(item.id)) ? 'selected' : '')} key={item.id}>
                <input type="checkbox" checked={editDraft.category_ids.includes(Number(item.id))} onChange={()=>setEditDraft((current)=>{
                  const exists=current.category_ids.includes(Number(item.id));
                  if(exists) return {...current,category_ids:current.category_ids.filter((id)=>id!==Number(item.id))};
                  if(current.category_ids.length>=3) { notify('Можно выбрать не более трёх категорий.'); return current; }
                  return {...current,category_ids:[...current.category_ids,Number(item.id)]};
                })}/>
                <span>{item.icon || '•'} {item.title}</span>
              </label>)}
            </div>
            {editingPublication.is_admin_edit && <><label>Причина изменения (обязательно)</label><textarea rows={2} maxLength={500} value={adminEditReason} onChange={(e)=>setAdminEditReason(e.target.value)} placeholder="Например: исправление ошибочного описания"/></>}
            <label>Фотография сообщества</label>
            <div className="edit-avatar-row">
              <div className="edit-avatar-preview">{editImagePreview ? <img src={editImagePreview} alt="Предпросмотр"/> : avatarUrl(editingPublication) ? <img src={avatarUrl(editingPublication)} alt="Текущая фотография"/> : (editDraft.title || '?').slice(0,1).toUpperCase()}</div>
              <div><input type="file" accept="image/*" onChange={(e)=>{const next=e.target.files?.[0] || null;setEditImageFile(next);setEditImagePreview(next ? URL.createObjectURL(next) : '');}}/><small>JPG, PNG или WEBP · до 8 МБ</small></div>
            </div>
            <div className="edit-community-actions">
              <button type="button" className="secondary-button" disabled={editSubmitting} onClick={()=>setEditingPublication(null)}>Отмена</button>
              <button type="submit" className="primary-button" disabled={editSubmitting || (editingPublication.is_admin_edit && adminEditReason.trim().length < 3)}>{editSubmitting ? <><LoaderCircle className="spin" size={15}/> Сохраняем…</> : editingPublication.is_admin_edit ? <><Check size={15}/> Сохранить изменения</> : <><Send size={15}/> Отправить на модерацию</>}</button>
            </div>
          </form>
        </section>
      </div>}
      {selectedQueueItem && <div className="modal-backdrop queue-detail-backdrop" onClick={()=>setSelectedQueueItem(null)}>
        <section className="queue-detail-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setSelectedQueueItem(null)} aria-label="Закрыть"><X size={18}/></button>
          {selectedQueueItem.type === 'report' ? <>
            <div className="eyebrow">ЖАЛОБА НА СООБЩЕСТВО · №{selectedQueueItem.report_id || selectedQueueItem.id}</div>
            <div className="queue-channel-preview">
              {selectedQueueItem.avatar_path ? <img src={`${CFG.url}/storage/v1/object/public/community-media/${selectedQueueItem.avatar_path}`} alt={`Фотография сообщества ${selectedQueueItem.title}`}/> : <div className="queue-channel-preview-fallback">{(selectedQueueItem.title || '?').slice(0,1).toUpperCase()}</div>}
              <div><h2>{selectedQueueItem.title}</h2><small>{selectedQueueItem.username ? '@' + selectedQueueItem.username : 'Telegram-сообщество'}</small></div>
            </div>
            <span className="status status-report">Жалоба ожидает рассмотрения</span>
            <div className="queue-detail-section">
              <h3><CircleAlert size={16}/> Причина жалобы</h3>
              <b>{selectedQueueItem.category_label || selectedQueueItem.category || 'Не указана'}</b>
              <p>{selectedQueueItem.report_description || 'Дополнительное описание не указано.'}</p>
            </div>
            <div className="queue-detail-grid">
              <div><small>Сообщество №</small><b>{selectedQueueItem.community_id}</b></div>
              <div><small>Получена</small><b>{selectedQueueItem.at ? new Date(selectedQueueItem.at).toLocaleString('ru-RU') : 'Дата не указана'}</b></div>
            </div>
            <div className="queue-detail-section">
              <h3><Send size={16}/> Telegram-сообщество</h3>
              <b className="queue-detail-username">@{selectedQueueItem.username || 'username не указан'}</b>
              <button className="secondary-button full" disabled={!selectedQueueItem.username} onClick={()=>openTelegram(selectedQueueItem.username)}>Открыть сообщество в Telegram <ExternalLink size={15}/></button>
            </div>
            <div className="queue-detail-section queue-sender-section">
              <h3><Users size={16}/> Кто отправил жалобу</h3>
              <div className="queue-sender-card">
                <span className="queue-sender-avatar">{selectedQueueItem.reporter_photo_url ? <img src={selectedQueueItem.reporter_photo_url} alt="" referrerPolicy="no-referrer"/> : (selectedQueueItem.reporter || 'П').slice(0,1).toUpperCase()}</span>
                <span><b>{selectedQueueItem.reporter || 'Пользователь Telegram'}</b><small>{selectedQueueItem.reporter_username ? '@' + String(selectedQueueItem.reporter_username).replace(/^@/,'') : 'Telegram username не указан'}</small>{selectedQueueItem.reporter_tid && <small>ID: {selectedQueueItem.reporter_tid}</small>}</span>
              </div>
              <button className="secondary-button full" disabled={!selectedQueueItem.reporter_username && !selectedQueueItem.reporter_tid} onClick={()=>openTelegramUser(selectedQueueItem.reporter_username,selectedQueueItem.reporter_tid)}>Открыть профиль отправителя <ExternalLink size={15}/></button>
            </div>
            {canModerate && <>
              <div className="queue-detail-section report-review-comment">
                <h3><MessageCircle size={16}/> Комментарий модератора <small>необязательно</small></h3>
                <textarea value={reportReviewComment} maxLength={500} onChange={(e)=>setReportReviewComment(e.target.value)} placeholder="Добавь пояснение к решению, если нужно…" />
                <span>{reportReviewComment.length}/500</span>
              </div>
              <div className="queue-detail-actions">
                <button className="approve-button" onClick={()=>{setReportActionItem(selectedQueueItem);setReportActionChoice('none');setReportActionReason('');setSelectedQueueItem(null);}}><Check size={16}/> Принять жалобу</button>
                <button className="reject-button" onClick={()=>resolveCommunityReport(selectedQueueItem,'dismissed')}><X size={16}/> Отклонить жалобу</button>
              </div>
            </>}
          </> : <>
          <div className="eyebrow">{selectedQueueItem.type === "edit" ? "ИЗМЕНЕНИЕ ПРОФИЛЯ" : "ЗАЯВКА НА МОДЕРАЦИЮ"} · №{selectedQueueItem.id}</div>
          <div className="queue-channel-preview">
            {selectedQueueItem.avatar_path
              ? <img src={`${CFG.url}/storage/v1/object/public/community-media/${selectedQueueItem.avatar_path}`} alt={`Фотография канала ${selectedQueueItem.title}`} />
              : <div className="queue-channel-preview-fallback">{(selectedQueueItem.title || '?').slice(0, 1).toUpperCase()}</div>}
            <div><h2>{selectedQueueItem.title}</h2><small>{selectedQueueItem.username ? '@' + selectedQueueItem.username : 'Telegram-сообщество'}</small></div>
          </div>
          <span className="status status-pending">{selectedQueueItem.type === 'edit' ? 'Изменение опубликованного профиля' : 'На модерации'}</span>
          {selectedQueueItem.type === 'edit' && <div className="queue-edit-comparison">
            <div className="queue-edit-version"><small>ТЕКУЩАЯ ВЕРСИЯ</small>{selectedQueueItem.current?.avatar_path && <img className="queue-edit-avatar" src={CFG.url + '/storage/v1/object/public/community-media/' + selectedQueueItem.current.avatar_path} alt="Текущий аватар"/>}<b>{selectedQueueItem.current?.title}</b><p>{selectedQueueItem.current?.description || 'Описание не добавлено.'}</p></div>
            <div className="queue-edit-version proposed"><small>ПРЕДЛОЖЕННЫЕ ИЗМЕНЕНИЯ</small>{selectedQueueItem.proposed?.avatar_path && <img className="queue-edit-avatar" src={CFG.url + '/storage/v1/object/public/community-media/' + selectedQueueItem.proposed.avatar_path} alt="Новый аватар"/>}<b>{selectedQueueItem.proposed?.title}</b><p>{selectedQueueItem.proposed?.description || 'Описание не добавлено.'}</p><small>Категории: {(selectedQueueItem.proposed?.category_ids || []).map(categoryLabel).join(', ')}</small></div>
          </div>}
          <div className="queue-detail-section">
            <h3><FileText size={16}/> {selectedQueueItem.type === 'edit' ? 'Описание текущего профиля' : 'Описание'}</h3>
            <p>{selectedQueueItem.description || 'Отправитель не добавил описание.'}</p>
          </div>
          <div className="queue-detail-grid">
            <div><small>Категория</small><b>{selectedQueueItem.category || 'Не указана'}</b></div>
            <div><small>Тип сообщества</small><b>{['channel','telegram_channel'].includes(String(selectedQueueItem.kind || '').toLowerCase()) ? 'Канал' : ['supergroup','group','chat'].includes(String(selectedQueueItem.kind || '').toLowerCase()) ? 'Группа / чат' : 'Тип не указан'}</b></div>
            <div><small>Отправлено</small><b>{selectedQueueItem.at ? new Date(selectedQueueItem.at).toLocaleString('ru-RU') : 'Дата не указана'}</b></div>
            <div><small>Теги</small><b>{Array.isArray(selectedQueueItem.tags) && selectedQueueItem.tags.length ? selectedQueueItem.tags.join(', ') : 'Нет тегов'}</b></div>
          </div>
          <div className="queue-detail-section">
            <h3><Send size={16}/> Telegram-сообщество</h3>
            <b className="queue-detail-username">@{selectedQueueItem.username || 'username не указан'}</b>
            <button className="secondary-button full" disabled={!selectedQueueItem.username} onClick={()=>openTelegram(selectedQueueItem.username)}>Открыть канал в Telegram <ExternalLink size={15}/></button>
          </div>
          <div className="queue-detail-section queue-sender-section">
            <h3><Users size={16}/> Кто отправил заявку</h3>
            <div className="queue-sender-card">
              <span className="queue-sender-avatar">{selectedQueueItem.owner_photo_url ? <img src={selectedQueueItem.owner_photo_url} alt="" referrerPolicy="no-referrer"/> : (selectedQueueItem.owner || 'П').slice(0,1).toUpperCase()}</span>
              <span><b>{selectedQueueItem.owner || 'Пользователь Telegram'}</b><small>{selectedQueueItem.owner_username ? '@' + String(selectedQueueItem.owner_username).replace(/^@/,'') : 'Telegram username не указан'}</small>{selectedQueueItem.owner_tid && <small>ID: {selectedQueueItem.owner_tid}</small>}</span>
            </div>
            <button className="secondary-button full" disabled={!selectedQueueItem.owner_username && !selectedQueueItem.owner_tid} onClick={()=>openTelegramUser(selectedQueueItem.owner_username,selectedQueueItem.owner_tid)}>Открыть профиль отправителя <ExternalLink size={15}/></button>
            {!selectedQueueItem.owner_username && !selectedQueueItem.owner_tid && <p className="queue-profile-hint">Данные профиля появятся после применения SQL-миграции в Supabase.</p>}
          </div>
          {canModerate && <div className="queue-detail-actions">
            <button className="approve-button" onClick={()=>selectedQueueItem.type === 'edit' ? moderateEdit(selectedQueueItem,'approved') : moderate(selectedQueueItem,'approved')}><Check size={16}/> {selectedQueueItem.type === 'edit' ? 'Применить изменения' : 'Одобрить заявку'}</button>
            <button className="reject-button" onClick={()=>{setRejecting(selectedQueueItem);setSelectedQueueItem(null);setRejectReason('');}}><X size={16}/> Отклонить</button>
          </div>}

          </>}
        </section>
      </div>}
      {details && <div className="modal-backdrop" onClick={()=>setDetails(null)}><section className={`detail-modal card-theme-${CARD_THEMES.some((theme) => theme.id === details.card_theme) ? details.card_theme : 'default'} ${details.is_admin_preview ? 'admin-community-detail-modal' : ''} ${avatarUrl(details) ? 'detail-modal-art' : ''}`} style={avatarUrl(details) ? {'--community-art': `url("${avatarUrl(details)}")`} : undefined} onClick={(e)=>e.stopPropagation()}><div className="detail-modal-top-actions">
          {!details.is_admin_preview && <button className="modal-report" type="button" onClick={openCommunityReport} aria-label="Пожаловаться на сообщество" title="Пожаловаться"><CircleAlert size={18}/></button>}
          <button className="modal-close" onClick={()=>setDetails(null)} aria-label="Закрыть"><X size={18}/></button>
        </div><div className="detail-modal-scroll"><div className="detail-avatar">{avatarUrl(details)?<img src={avatarUrl(details)} alt=""/>:(details.title||'?').slice(0,1)}</div><div className="eyebrow">{categoryNames(details)}</div><h2>{details.title}</h2><p className="detail-username">@{details.username}</p><p>{details.description || 'Описание не добавлено.'}</p><div className="detail-stats"><Metric icon={Trophy} value={fmt(details.rank)} label="Место"/><Metric icon={ThumbsUp} value={fmt(details.votes)} label="Голоса"/><Metric icon={Flame} value={`+${fmt(details.growth)}`} label="За неделю"/></div>{details.is_admin_preview ? <><div className="admin-detail-status"><span className={`status status-${details.status}`}>{STATUS[details.status]?.[0] || details.status}</span>{details.admin_action_reason && <small>Причина последнего действия: {details.admin_action_reason}</small>}</div>
          <section className="admin-owner-verified-panel">
          <div className="admin-owner-verified-copy">
            <b>Владелец подтверждён</b>
            <small>{details.owner_verified ? "Права владельца подтверждены" : "Подтверждение не пройдено"}</small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(details.owner_verified)}
            aria-label="Владелец подтверждён"
            className={`admin-owner-verified-switch ${details.owner_verified ? "is-active" : ""}`}
            disabled={ownerVerifiedSaving || !["master_admin", "admin"].includes(me?.role)}
            onClick={() => setAdminOwnerVerified(details, !details.owner_verified)}
          ><span/></button>
        </section>
        <section className="admin-insights-panel">
            <div className="admin-insights-heading"><b>Статистика и история</b><button type="button" className="text-action" onClick={()=>openAdminCommunity(details)}><RefreshCw size={13}/> Обновить</button></div>
            {adminInsightsLoading ? <small className="admin-insights-muted">Загружаем данные…</small> : adminInsights ? <>
              <div className="admin-insights-grid">
                <div><b>{fmt(adminInsights.clicks_all)}</b><small>Переходы всего</small></div>
                <div><b>{fmt(adminInsights.clicks_week)}</b><small>Переходы за 7 дней</small></div>
                <div><b>{fmt(adminInsights.votes_all)}</b><small>Голоса</small></div>
                <div><b>{fmt(adminInsights.reports_count)}</b><small>Жалобы</small></div>
              </div>
              <div className="admin-history-list"><b>Последние действия</b>
                {adminInsights.history?.length ? adminInsights.history.map((entry)=><div className="admin-history-item" key={entry.id}><span>{entry.label}</span><small>{entry.at ? new Date(entry.at).toLocaleString('ru-RU') : 'Дата неизвестна'}{entry.actor ? ' · '+entry.actor : ''}</small>{entry.reason && <small>Причина: {entry.reason}</small>}</div>) : <small className="admin-insights-muted">История пока пустая.</small>}
              </div>
            </> : <small className="admin-insights-muted">Не удалось загрузить статистику.</small>}
          </section>
          <div className="detail-actions admin-detail-actions"><button className="primary-button" onClick={()=>openCommunityTelegram(details)}>Открыть в Telegram <ExternalLink size={15}/></button>{!details.deleted_at && details.status !== 'deleted' && <button className="secondary-button" onClick={()=>openAdminEdit(details)}><Pencil size={15}/> Редактировать</button>}{(details.status === 'frozen' || details.status === 'deleted' || details.deleted_at) && <button className="approve-button" onClick={()=>adminRestore(details)}>Восстановить</button>}{!details.deleted_at && details.status === 'approved' && <button className="secondary-button" onClick={()=>adminFreeze(details)}>Заморозить</button>}{!details.deleted_at && details.status !== 'deleted' && <button className="secondary-button" onClick={()=>adminDelete(details)}>В архив</button>}{(details.deleted_at || details.status === 'deleted') && <button className="reject-button" onClick={()=>adminPurge(details)}>Удалить окончательно</button>}</div></> : <div className="detail-actions"><button className={`secondary-button favorite-detail-button ${favoriteIds.has(Number(details.id)) ? 'favorite-selected' : ''}`} onClick={()=>changeFavorite(details.id)}><Bookmark size={16}/>{favoriteIds.has(Number(details.id))?'Убрать из избранного':'Добавить в избранное'}</button><button className="primary-button" onClick={()=>changeVote(details.id)}>{votedIds.has(Number(details.id))?'Отменить голос':'Проголосовать'}</button><button className="secondary-button" onClick={()=>openCommunityTelegram(details)}>Открыть в Telegram <ExternalLink size={15}/></button>{details.website_url && <button className="secondary-button website-detail-button" onClick={()=>openExternalSite(details.website_url)}><ExternalLink size={15}/> Открыть сайт</button>}</div>}</div></section></div>}
      {reportOpen && details && <div className="modal-backdrop report-modal-backdrop" onClick={()=>!reportSubmitting && setReportOpen(false)}>
        <section className="report-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" type="button" onClick={()=>setReportOpen(false)} disabled={reportSubmitting} aria-label="Закрыть"><X size={18}/></button>
          {reportMode === 'choose' ? <>
            <div className="eyebrow"><CircleAlert size={14}/> СООБЩЕСТВО</div>
            <h2>Что Вы хотите сделать?</h2>
            <p className="report-intro">{details.title}</p>
            <div className="report-choice-list">
              <button type="button" className="report-choice-card report-choice-owner" onClick={startOwnerCommunityRequest}>
                <span className="report-choice-icon"><ShieldCheck size={21}/></span>
                <span className="report-choice-copy"><b>Я владелец сообщества</b><small>Сообщество опубликовано без моего разрешения. Хочу подтвердить свои права.</small></span>
                <ChevronRight size={18}/>
              </button>
              <button type="button" className="report-choice-card report-choice-complaint" onClick={()=>setReportMode('report')}>
                <span className="report-choice-icon"><Flag size={21}/></span>
                <span className="report-choice-copy"><b>Пожаловаться на сообщество</b><small>Сообщить о спаме, мошенничестве или нарушении правил.</small></span>
                <ChevronRight size={18}/>
              </button>
            </div>
          </> : <>
            <button type="button" className="report-back-button" onClick={()=>setReportMode('choose')} disabled={reportSubmitting}><ChevronLeft size={15}/> Назад</button>
            <div className="eyebrow"><CircleAlert size={14}/> ЖАЛОБА НА СООБЩЕСТВО</div>
            <h2>Что не так с этим сообществом?</h2>
            <p className="report-intro">{details.title}</p>
            <form onSubmit={submitCommunityReport}>
              <label htmlFor="report-category">Причина жалобы</label>
              <select id="report-category" value={reportCategory} onChange={(e)=>setReportCategory(e.target.value)}>
                {REPORT_CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}
              </select>
              {reportCategory === 'other' && <>
                <label htmlFor="report-reason">Опишите проблему</label>
                <textarea id="report-reason" rows={4} maxLength={500} value={reportReason} onChange={(e)=>setReportReason(e.target.value)} placeholder="Расскажите, что именно нарушает правила…"/>
                <small className="report-counter">{reportReason.length}/500</small>
              </>}
              <button type="submit" className="reject-button full" disabled={reportSubmitting || (reportCategory === 'other' && reportReason.trim().length < 3)}>{reportSubmitting ? <><LoaderCircle className="spin" size={15}/> Отправляем…</> : <><Send size={15}/> Отправить жалобу</>}</button>
            </form>
            <p className="report-footnote">Жалоба поступит модераторам. Сообщество не будет удалено автоматически.</p>
          </>}
        </section>
      </div>}
      {rejecting && <div className="modal-backdrop" onClick={()=>setRejecting(null)}><section className="confirm-modal" onClick={(e)=>e.stopPropagation()}><button className="modal-close" onClick={()=>setRejecting(null)}><X size={18}/></button><h2>{rejecting.type === 'edit' ? 'Отклонить изменения профиля' : 'Отклонить публикацию'}</h2><p>{rejecting.title}</p><label>Причина (минимум 3 символа)</label><textarea rows={3} value={rejectReason} onChange={(e)=>setRejectReason(e.target.value)} placeholder="Укажи причину отказа"/><button className="reject-button full" disabled={rejectReason.trim().length<3} onClick={()=>rejecting.type === 'edit' ? moderateEdit(rejecting,'rejected',rejectReason) : moderate(rejecting,'rejected',rejectReason)}>Подтвердить отклонение</button></section></div>}
      {reportActionItem && <div className="modal-backdrop" onClick={()=>setReportActionItem(null)}>
        <section className="confirm-modal moderation-action-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setReportActionItem(null)} aria-label="Закрыть"><X size={18}/></button>
          <div className="eyebrow">РЕШЕНИЕ ПО ЖАЛОБЕ</div>
          <h2>Жалоба принята. Что сделать с сообществом?</h2>
          <p>{reportActionItem.title}</p>
          <div className="report-action-options">
            <label><input type="radio" name="report-action" checked={reportActionChoice==='none'} onChange={()=>setReportActionChoice('none')}/> Ничего не делать — оставить сообщество как есть</label>
            <label><input type="radio" name="report-action" checked={reportActionChoice==='freeze'} onChange={()=>setReportActionChoice('freeze')}/> Заморозить — временно скрыть из каталога</label>
            <label><input type="radio" name="report-action" checked={reportActionChoice==='delete'} onChange={()=>setReportActionChoice('delete')}/> Удалить — переместить сообщество в архив. Его можно будет восстановить</label>
          </div>
          {reportActionChoice !== 'none' && <>
            <label>{reportActionChoice === 'freeze' ? 'Причина заморозки (обязательно)' : 'Причина удаления в архив (обязательно)'}</label>
            <textarea rows={3} maxLength={500} value={reportActionReason} onChange={(e)=>setReportActionReason(e.target.value)} placeholder="Обоснуй принятое решение (минимум 3 символа)"/>
          </>}
          <div className="queue-detail-actions">
            <button className="secondary-button" onClick={()=>setReportActionItem(null)}>Отмена</button>
            <button className={reportActionChoice==='delete'?'reject-button':'approve-button'} disabled={reportActionChoice!=='none' && reportActionReason.trim().length<3} onClick={()=>resolveCommunityReport(reportActionItem,'resolved',reportActionChoice,reportActionReason)}>{reportActionChoice==='delete'?'Переместить в архив':reportActionChoice==='freeze'?'Подтвердить заморозку':'Принять без изменений'}</button>
          </div>
        </section>
      </div>}
      {communityAction && <div className="modal-backdrop" onClick={()=>!communityActionSaving && setCommunityAction(null)}>
        <section className="confirm-modal moderation-action-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>!communityActionSaving && setCommunityAction(null)} aria-label="Закрыть"><X size={18}/></button>
          <h2>{communityAction.type==='freeze'?'Временно заморозить сообщество':communityAction.type==='restore'?'Восстановить сообщество':communityAction.type==='purge'?'Окончательно удалить сообщество':'Переместить сообщество в архив'}</h2>
          <p>{communityAction.item.title}</p>
          <label>{communityAction.type==='freeze'?'Причина заморозки':communityAction.type==='restore'?'Почему принято решение восстановить сообщество':communityAction.type==='purge'?'Причина окончательного удаления':'Причина перемещения в архив'} (обязательно)</label>
          <textarea rows={3} maxLength={500} value={communityActionReason} onChange={(e)=>setCommunityActionReason(e.target.value)} placeholder="Обоснуй решение (минимум 3 символа)"/>
          <div className="queue-detail-actions">
            <button className="secondary-button" disabled={communityActionSaving} onClick={()=>setCommunityAction(null)}>Отмена</button>
            <button className={communityAction.type==='delete'?'reject-button':'approve-button'} disabled={communityActionSaving || communityActionReason.trim().length<3} onClick={submitCommunityAction}>{communityActionSaving?'Сохраняем…':communityAction.type==='freeze'?'Заморозить':communityAction.type==='restore'?'Восстановить':communityAction.type==='purge'?'Удалить окончательно':'В архив'}</button>
          </div>
        </section>
      </div>}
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


function BootLoader() {
  const letters = ['B', 'E', 'N', 'D', 'O', 'R', '-', 'X'];
  return (
    <div className="boot-loader" role="status" aria-label="Загрузка Bendor-X">
      <div className="boot-brand">
        <div className="boot-loader-wordmark" aria-label="BENDOR-X">
          {letters.map((letter, index) => (
            <span key={index} style={{'--letter-index': index}}>{letter}</span>
          ))}
        </div>
        <div className="boot-loader-tagline">Продвигай.Находи.Расти.</div>
      </div>
      <div className="boot-loader-track" aria-hidden="true"><span /></div>
    </div>
  );
}

function EmptyState({ text }) { return <div className="empty-state"><span><Search size={22}/></span><p>{text}</p></div>; }
function Metric({ icon: Icon, value, label }) { return <div className="metric"><span><Icon size={16}/></span><b>{value}</b><small>{label}</small></div>; }
function SubscriptionGate({ onCheck, checking, reason, error }) {
  const needsTelegram = reason === 'telegram';
  return (
    <section style={{minHeight:'58vh',display:'grid',placeItems:'center',padding:'24px 18px'}}>
      <div style={{width:'100%',maxWidth:430,padding:26,borderRadius:24,background:'linear-gradient(145deg,#1b1d29,#12141c)',border:'1px solid rgba(157,130,255,.28)',boxShadow:'0 24px 70px rgba(0,0,0,.35)',textAlign:'center'}}>
        <div style={{width:68,height:68,margin:'0 auto 18px',display:'grid',placeItems:'center',borderRadius:22,background:'rgba(130,98,255,.16)',color:'#b9a5ff'}}><ShieldCheck size={34}/></div>
        <div style={{fontSize:11,fontWeight:800,letterSpacing:2,color:'#a995ff',marginBottom:9}}>BENDOR-X · ДОСТУП</div>
        <h2 style={{fontSize:24,lineHeight:1.2,margin:'0 0 10px',color:'#fff'}}>Подпишись на наш канал</h2>
        <p style={{fontSize:14,lineHeight:1.6,color:'#aeb0c0',margin:'0 0 22px'}}>Чтобы пользоваться Bendor-X, подпишись на официальный канал и нажми кнопку проверки.</p>
        <a href="https://t.me/BendorX" target="_blank" rel="noreferrer" style={{display:'flex',justifyContent:'center',alignItems:'center',gap:9,width:'100%',boxSizing:'border-box',padding:'14px 18px',borderRadius:14,background:'linear-gradient(100deg,#7657e8,#9b70ff)',color:'#fff',fontWeight:800,textDecoration:'none',marginBottom:11}}><ExternalLink size={17}/> Подписаться на @BendorX</a>
        <button type="button" onClick={onCheck} disabled={checking || needsTelegram} style={{width:'100%',padding:'14px 18px',borderRadius:14,border:'1px solid rgba(255,255,255,.14)',background:'rgba(255,255,255,.06)',color:'#fff',fontWeight:750,opacity:checking || needsTelegram ? .55 : 1,cursor:checking || needsTelegram ? 'default' : 'pointer'}}>{checking ? 'Проверяем подписку…' : 'Я подписался — проверить'}</button>
        {needsTelegram && <p style={{fontSize:12,color:'#f0c879',margin:'14px 0 0'}}>Открой приложение через Telegram-бота, чтобы проверить аккаунт.</p>}
        {error && <p style={{fontSize:12,color:'#ff9a9a',margin:'12px 0 0'}}>{error}</p>}
      </div>
    </section>
  );
}

function TelegramGate() {
  const webApp = window.Telegram?.WebApp;
  const hashHasLaunchData = window.location.hash.includes('tgWebAppData');
  const queryHasLaunchData = new URLSearchParams(window.location.search).has('tgWebAppData');
  return <div className="telegram-gate">
    <span><LogIn size={25}/></span><h3>Открой Bendor-X в Telegram</h3>
    <p>Для голосования, избранного, публикаций и профиля нужна подтверждённая авторизация Telegram.</p>
    <a href="https://t.me/BendorX_bot" target="_blank" rel="noreferrer">Перейти к боту <ArrowRight size={15}/></a>
    <div style={{marginTop:16,padding:12,borderRadius:10,background:'rgba(255,255,255,.05)',textAlign:'left',fontSize:12,lineHeight:1.8}}>
      <b>Диагностика запуска (без личных данных)</b><br/>
      Telegram SDK: {window.Telegram ? 'подключён' : 'не найден'}<br/>
      WebApp: {webApp ? 'доступен' : 'не найден'}<br/>
      initData: {webApp?.initData ? 'получен' : 'пустой'} (длина: {webApp?.initData?.length || 0})<br/>
      Данные пользователя: {webApp?.initDataUnsafe?.user ? 'получены' : 'не получены'}<br/>
      Параметры запуска в адресе: {hashHasLaunchData || queryHasLaunchData ? 'есть' : 'не обнаружены'}<br/>
      Платформа: {webApp?.platform || 'не определена'} · Версия: {webApp?.version || 'не определена'}
    </div>
  </div>;
}