import React from 'react';

export default function MyVotesPage({
  PageHeader,
  TelegramGate,
  EmptyState,
  CommunityCard,
  initData,
  votedCommunities,
  communityCardProps,
}) {
  return (
    <>
      <PageHeader eyebrow="ЛИЧНЫЙ КАБИНЕТ" title="Мои голосования" subtitle="Сообщества, за которые ты отдавал голос."/>
      {!initData ? <TelegramGate/> : <div className="community-list">{votedCommunities.length ? votedCommunities.map((item)=><CommunityCard {...communityCardProps} key={item.id} item={item} compact/>) : <EmptyState text="Ты ещё не голосовал за сообщества."/>}</div>}
    </>
  );
}
