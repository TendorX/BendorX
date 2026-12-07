import { Flame, ThumbsUp } from 'lucide-react';
import { CARD_THEMES } from '../../../config/appConfig.js';
import { fmt } from '../../../utils/format.js';

export default function CommunityCard({
  item, compact = false, badge = '', featured = false,
  avatarUrl = () => '',
  categoryNames = () => '',
  openCommunity = () => {},
  openTelegram = () => {},
  changeVote = () => {},
  voteNoticeIds = new Set(),
  votedIds = new Set(),
}) {
  const imageUrl = avatarUrl(item);

  return (
    <article className={`community-card ${compact ? 'compact' : ''} ${featured ? 'featured-promotion-card' : ''} card-theme-${CARD_THEMES.some((theme) => theme.id === item.card_theme) ? item.card_theme : 'default'} ${item.card_emoji ? 'has-card-emoji' : ''} ${imageUrl ? 'community-card-art' : ''}`} style={imageUrl ? {'--community-art': `url("${imageUrl}")`} : undefined}>
          {item.card_emoji && <div className="community-emoji-pattern" aria-hidden="true">{Array.from({length:12},(_,i)=><span key={i} className={`emoji-mark emoji-mark-${i+1}`}>{item.card_emoji}</span>)}</div>}
          <button className="community-main" onClick={() => featured ? openCommunity(item) : item.is_external_promotion ? openTelegram(item.link || item.username) : openCommunity(item)}>
            {imageUrl ? <img className="avatar" src={imageUrl} alt="" /> : <div className="avatar fallback">{(item.title || '?').slice(0, 1).toUpperCase()}</div>}
            <span className="community-copy">
              <strong>{item.title}</strong>
              {badge && <span className="community-card-badge">{badge}</span>}
              {!featured && <small>{item.username && !String(item.username).startsWith('priv_') ? `@${item.username}` : 'Закрытое сообщество'} <i>·</i> {item.kind === 'bot' ? 'Бот' : item.kind === 'channel' ? 'Канал' : 'Группа / чат'} <i>·</i> {categoryNames(item)}</small>}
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
          </div>}
          {!featured && <div className="community-actions">
            {!item.is_external_promotion && (voteNoticeIds.has(Number(item.id))
              ? <span className="vote-button vote-confirmed" role="status">Вы проголосовали</span>
              : !votedIds.has(Number(item.id)) && <button className="vote-button" onClick={() => changeVote(item.id)}><ThumbsUp size={15}/> Голос</button>)}
          </div>}
        </article>
  );
}
