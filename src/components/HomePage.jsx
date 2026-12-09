import React, { useState } from 'react';
import { Dices, X, Bot, Users } from 'lucide-react';

export default function HomePage({
  PromotionCarousel,
  CommunityCard,
  communityCardProps,
  promotionSlides,
  setPromotionOpen,
  surpriseState,
  startSurprise,
  surpriseWindowRef,
  surpriseWinnerRef,
  avatarUrl,
  query,
  setQuery,
  loadPublic,
  notify,
  homeCommunities,
  EmptyState
}) {
  const [homeKind, setHomeKind] = useState('communities');
  const visibleCommunities = homeCommunities.filter(item => homeKind === 'bots' ? item.kind === 'bot' : item.kind !== 'bot');

  return (
    <>
      <PromotionCarousel
        slides={promotionSlides}
        renderCommunityCard={(item) => <CommunityCard {...communityCardProps} item={item} featured />}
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
                {avatarUrl(item) ? <img src={avatarUrl(item)} alt="" loading="lazy" decoding="async"/> : <span className="surprise-avatar-fallback">{(item.title || "?").slice(0,1).toUpperCase()}</span>}
                <b>{item.title || "Сообщество"}</b>
                <small>{item.username && !String(item.username).startsWith('priv_') ? '@' + item.username : 'Закрытое сообщество'}</small>
              </div>)}
            </div>
          </div>
          <div className="surprise-roulette-caption">{surpriseState.phase === "spinning" ? "Выбираем случайное сообщество…" : "Сообщество выбрано"}</div>
        </div>}
      </section>
      <div className="home-kind-switch" role="tablist" aria-label="Тип публикаций на главной">
        <button type="button" role="tab" aria-selected={homeKind === 'communities'} className={homeKind === 'communities' ? 'active' : ''} onClick={() => setHomeKind('communities')}><Users size={17}/>Каналы / чаты</button>
        <button type="button" role="tab" aria-selected={homeKind === 'bots'} className={homeKind === 'bots' ? 'active' : ''} onClick={() => setHomeKind('bots')}><Bot size={17}/>Боты</button>
      </div>
      <div className="section-head home-section-heading">
        <div><h2>{query.trim() ? 'Результаты поиска' : homeKind === 'bots' ? 'Все боты' : 'Каналы / чаты'}</h2><p className="home-section-note">{query.trim() ? `По запросу «${query.trim()}»` : homeKind === 'bots' ? 'Боты с наибольшим количеством голосов.' : 'Каналы и чаты с наибольшим количеством голосов.'}</p></div>
        {query.trim() && <button className="text-action" onClick={()=>{setQuery('');loadPublic({query:'',category:'all',sort:'top'}).catch(err=>notify(err.message));}}>Очистить поиск <X size={14}/></button>}
      </div>
      {visibleCommunities.length
        ? <div className="community-list home-community-list">{visibleCommunities.map(item=><CommunityCard {...communityCardProps} key={item.id} item={item}/>)}</div>
        : <EmptyState text={query.trim() ? 'По этому запросу ничего не найдено. Попробуй другое название или @username.' : homeKind === 'bots' ? 'Пока нет одобренных ботов. После модерации они появятся здесь.' : 'Пока нет одобренных каналов и чатов. После модерации они появятся здесь.'}/>}
    </>
  );
}
