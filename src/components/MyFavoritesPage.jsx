import React from 'react';

export default function MyFavoritesPage({
  PageHeader,
  TelegramGate,
  EmptyState,
  CommunityCard,
  initData,
  favCommunities,
  communityCardProps,
}) {
  return (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Избранное" subtitle="Сохранённые сообщества."/>
      {!initData ? <TelegramGate/> : <div className="community-list">{favCommunities.length ? favCommunities.map((item)=><CommunityCard {...communityCardProps} key={item.id} item={item} compact/>) : <EmptyState text="В избранном пока пусто. Сохраняй понравившиеся сообщества закладкой."/>}</div>}
    </>
  );
}
