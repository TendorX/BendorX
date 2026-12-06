import {
  Bell,
  Bookmark,
  ChevronRight,
  FileText,
  Headset,
  LayoutDashboard,
  BellRing,
  Lightbulb,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { EmptyState, Metric, TelegramGate } from '../../components/common/AppOverlays.jsx';
import CommunityCard from '../communities/components/CommunityCard.jsx';
import { STATUS } from '../../config/appConfig.js';
import { fmt } from '../../utils/telegram.js';

/**
 * Профиль пользователя и его простые подразделы.
 * Загрузка данных и обработчики остаются в корневом координаторе.
 */
export default function ProfilePage({
  mode = 'main',
  PageHeader,
  initData,
  telegramUser,
  me,
  myCommunities,
  votedCommunities,
  favCommunities,
  supportUnread,
  unreadNoteCount,
  isStaff,
  onOpenSupport,
  onOpenNotifications,
  onOpenAdmin,
  onOpenPublication,
  setTab,
  communityCardProps,
}) {
  if (mode === 'publications') {
    return (
      <>
        <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Мои публикации" subtitle="Нажми на публикацию, чтобы открыть её статистику."/>
        {!initData ? <TelegramGate/> : (
          <div className="my-pubs">
            {myCommunities.length ? myCommunities.map((item) => (
              <button className="my-pub my-pub-button" key={item.id} onClick={() => onOpenPublication(item)}>
                <div className="my-pub-main">
                  <b>{item.title}</b>
                  <small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'} · {fmt(item.votes)} голосов</small>
                  {item.edit_status === 'pending' && <small className="edit-status-note">Изменения профиля на модерации</small>}
                  {item.edit_status === 'rejected' && <small className="edit-status-note edit-status-rejected">Последняя редакция отклонена</small>}
                </div>
                <span className={'status status-' + item.status}>{STATUS[item.status]?.[0] || item.status}</span>
                <ChevronRight className="my-pub-chevron" size={17}/>
              </button>
            )) : <EmptyState text="У тебя пока нет публикаций."/>}
          </div>
        )}
      </>
    );
  }

  if (mode === 'votes' || mode === 'favorites') {
    const isVotes = mode === 'votes';
    const items = isVotes ? votedCommunities : favCommunities;
    return (
      <>
        <PageHeader
          eyebrow="ЛИЧНЫЙ КАБИНЕТ"
          title={isVotes ? 'Мои голосования' : 'Избранное'}
          subtitle={isVotes ? 'Сообщества, за которые ты отдавал голос.' : 'Сохранённые сообщества.'}
        />
        {!initData ? <TelegramGate/> : (
          <div className="community-list">
            {items.length ? items.map((item) => (
              <CommunityCard {...communityCardProps} key={item.id} item={item} compact/>
            )) : (
              <EmptyState text={isVotes
                ? 'Ты ещё не голосовал за сообщества.'
                : 'В избранном пока пусто. Сохраняй понравившиеся сообщества закладкой.'}/>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Профиль" subtitle="Твои публикации, голоса и сохранённые сообщества."/>
      {!initData ? <TelegramGate/> : <>
        <div className="profile-card">
          <div className="profile-avatar">
            {telegramUser?.photo_url
              ? <img src={telegramUser.photo_url} alt=""/>
              : (telegramUser?.first_name || 'T').slice(0, 1).toUpperCase()}
          </div>
          <div className="profile-info">
            <b>{[telegramUser?.first_name, telegramUser?.last_name].filter(Boolean).join(' ') || 'Пользователь Telegram'}</b>
            <span>@{telegramUser?.username || 'telegram_user'}</span>
            <small className="role-pill">{me?.role || 'user'}</small>
          </div>
          <ShieldCheck className="profile-shield" size={21}/>
        </div>
        <div className="metric-grid">
          <Metric icon={ThumbsUp} value={me?.voted?.length || 0} label="Голосов"/>
          <Metric icon={Bookmark} value={me?.favs?.length || 0} label="Избранное"/>
          <Metric icon={FileText} value={myCommunities.length} label="Публикации"/>
        </div>
        <div className="profile-menu">
          <button onClick={() => setTab('profile-publications')}>
            <FileText/><span><b>Мои публикации</b><small>Статус заявок и статистика</small></span><ChevronRight/>
          </button>
          <button onClick={() => setTab('profile-votes')}>
            <ThumbsUp/><span><b>Мои голосования</b><small>Сообщества, за которые ты голосовал</small></span><ChevronRight/>
          </button>
          <button onClick={onOpenNotifications}>
            <Bell/><span><b>Уведомления</b></span>
            {unreadNoteCount > 0 && <span className="notification-count" aria-label={`Непрочитанных уведомлений: ${unreadNoteCount}`}>{unreadNoteCount > 99 ? '99+' : unreadNoteCount}</span>}
            <ChevronRight/>
          </button>
          <button onClick={() => setTab('category-subscriptions')}>
            <BellRing/><span><b>Следить за категориями</b><small>Новые каналы, чаты и боты по интересам</small></span><ChevronRight/>
          </button>
          <button onClick={() => setTab('profile-favorites')}>
            <Bookmark/><span><b>Избранное</b><small>Сохранённые сообщества</small></span><ChevronRight/>
          </button>
          <button onClick={onOpenSupport}>
            <Headset/><span><b>Техподдержка</b><small>Помощь и история обращений</small></span>
            {supportUnread && <i className="support-unread-dot" aria-label="Есть непрочитанный ответ"/>}
            <ChevronRight/>
          </button>
          <button onClick={() => setTab('suggestions')}>
            <Lightbulb/><span><b>Предложения по улучшению</b><small>Поделитесь идеями для развития Bendor-X</small></span><ChevronRight/>
          </button>
          {isStaff && <button onClick={onOpenAdmin}><LayoutDashboard/><span><b>Панель управления</b></span><ChevronRight/></button>}
        </div>
      </>}
    </>
  );
}
