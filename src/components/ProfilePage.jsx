import React from 'react';
import { ShieldCheck, ThumbsUp, Bookmark, FileText, ChevronRight, Headset, Bell, LayoutDashboard, Lightbulb, BellRing } from 'lucide-react';

export default function ProfilePage({
  PageHeader,
  TelegramGate,
  Metric,
  initData,
  telegramUser,
  me,
  myCommunities,
  supportUnread,
  unreadNoteCount,
  isStaff,
  setTab,
  setSupportSelectedTicketId,
  setSupportCreateOpen,
  loadAdmin,
  notify,
}) {
  return (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Профиль" subtitle="Твои публикации, голоса и сохранённые сообщества."/>
      {!initData ? <TelegramGate/> : <>
        <div className="profile-card"><div className="profile-avatar">{telegramUser?.photo_url ? <img src={telegramUser.photo_url} alt=""/> : (telegramUser?.first_name || 'T').slice(0,1).toUpperCase()}</div><div className="profile-info"><b>{[telegramUser?.first_name,telegramUser?.last_name].filter(Boolean).join(' ') || 'Пользователь Telegram'}</b><span>@{telegramUser?.username || 'telegram_user'}</span><small className="role-pill">{me?.role || 'user'}</small></div><ShieldCheck className="profile-shield" size={21}/></div>
        <div className="metric-grid"><Metric icon={ThumbsUp} value={me?.voted?.length || 0} label="Голосов"/><Metric icon={Bookmark} value={me?.favs?.length || 0} label="Избранное"/><Metric icon={FileText} value={myCommunities.length} label="Публикации"/></div>
        <div className="profile-menu">
          <button onClick={()=>setTab('profile-publications')}><FileText/><span><b>Мои публикации</b><small>Статус заявок и статистика</small></span><ChevronRight/></button>
          <button onClick={()=>setTab('profile-votes')}><ThumbsUp/><span><b>Мои голосования</b><small>Сообщества, за которые ты голосовал</small></span><ChevronRight/></button>
          <button onClick={()=>setTab('notifications')}><Bell/><span><b>Уведомления</b></span>{unreadNoteCount > 0 && <span className="notification-count" aria-label={`Непрочитанных уведомлений: ${unreadNoteCount}`}>{unreadNoteCount > 99 ? '99+' : unreadNoteCount}</span>}<ChevronRight/></button>
          <button onClick={()=>setTab('category-subscriptions')}><BellRing/><span><b>Следить за категориями</b><small>Новые каналы, чаты и боты по интересам</small></span><ChevronRight/></button>
          <button onClick={()=>setTab('profile-favorites')}><Bookmark/><span><b>Избранное</b><small>Сохранённые сообщества</small></span><ChevronRight/></button>
          <button onClick={()=>{setSupportSelectedTicketId(null);setSupportCreateOpen(false);setTab('support');}}><Headset/><span><b>Техподдержка</b><small>Помощь и история обращений</small></span>{supportUnread && <i className="support-unread-dot" aria-label="Есть непрочитанный ответ"/>}<ChevronRight/></button>
          <button onClick={()=>setTab('suggestions')}><Lightbulb/><span><b>Предложения по улучшению</b><small>Поделитесь идеями для развития Bendor-X</small></span><ChevronRight/></button>
          {isStaff && <button onClick={()=>{setTab('admin');loadAdmin().catch(e=>notify(e.message));}}><LayoutDashboard/><span><b>Панель управления</b></span><ChevronRight/></button>}
        </div>
      </>}
    </>
  );
}
