import React from 'react';
import { ChevronRight } from 'lucide-react';

export default function MyPublicationsPage({
  PageHeader,
  TelegramGate,
  EmptyState,
  initData,
  myCommunities,
  openPublication,
  fmt,
  STATUS,
}) {
  return (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Мои публикации" subtitle="Нажми на публикацию, чтобы открыть её статистику."/>
      {!initData ? <TelegramGate/> : <div className="my-pubs">{myCommunities.length ? myCommunities.map((item)=><button className="my-pub my-pub-button" key={item.id} onClick={()=>openPublication(item)}><div className="my-pub-main"><b>{item.title}</b><small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'} · {fmt(item.votes)} голосов</small>{item.edit_status === 'pending' && <small className="edit-status-note">Изменения профиля на модерации</small>}{item.edit_status === 'rejected' && <small className="edit-status-note edit-status-rejected">Последняя редакция отклонена</small>}</div><span className={'status status-' + item.status}>{STATUS[item.status]?.[0] || item.status}</span><ChevronRight className="my-pub-chevron" size={17}/></button>) : <EmptyState text="У тебя пока нет публикаций."/>}</div>}
    </>
  );
}
