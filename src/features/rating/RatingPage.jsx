import { Bot, Crown, ExternalLink, LoaderCircle, ThumbsUp, Users } from 'lucide-react';
import { EmptyState } from '../../components/common/AppOverlays.jsx';
import { fmt } from '../../utils/telegram.js';

export default function RatingPage({
  PageHeader, leaderboardKind, setLeaderboardKind,
  leaderboardMetric, setLeaderboardMetric, leaderboardPeriod, setLeaderboardPeriod,
  leaderboardLoading, leaderboard, openCommunity, avatarUrl, categoryNames,
}) {
  return (
    <>
      <PageHeader eyebrow="ТАБЛИЦА ЛИДЕРОВ" title="Рейтинг" subtitle={leaderboardKind === 'bots' ? 'Топ Telegram-ботов по голосам и переходам.' : 'Топ каналов и чатов по голосам и переходам.'}/>
      <div className="leaderboard-kind-tabs" role="tablist" aria-label="Раздел рейтинга">
        <button type="button" role="tab" aria-selected={leaderboardKind === 'communities'} className={leaderboardKind === 'communities' ? 'active' : ''} onClick={() => setLeaderboardKind('communities')}><Users size={17}/>Каналы / чаты</button>
        <button type="button" role="tab" aria-selected={leaderboardKind === 'bots'} className={leaderboardKind === 'bots' ? 'active' : ''} onClick={() => setLeaderboardKind('bots')}><Bot size={17}/>Боты</button>
      </div>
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
}
