import React from 'react';
import { Bookmark, CircleAlert, ExternalLink, Flame, Pencil, RefreshCw, ThumbsUp, Trophy, X } from 'lucide-react';
import { Metric } from './AppStates.jsx';

export default function CommunityDetailModal({ details, setDetails, CARD_THEMES, avatarUrl, categories, categoryNames, fmt, STATUS, ownerVerifiedSaving, me, setAdminOwnerVerified, adminInsightsLoading, adminInsights, openAdminCommunity, openCommunityTelegram, openAdminEdit, adminRestore, adminFreeze, adminDelete, adminPurge, votedIds, changeVote, openExternalSite, favoriteIds, changeFavorite, openCommunityReport }) {
  return (
    <>
      {details && <div className="modal-backdrop" onClick={()=>setDetails(null)}><section className={`detail-modal card-theme-${CARD_THEMES.some((theme) => theme.id === details.card_theme) ? details.card_theme : 'default'} ${details.is_admin_preview ? 'admin-community-detail-modal' : ''} ${avatarUrl(details) ? 'detail-modal-art' : ''}`} style={avatarUrl(details) ? {'--community-art': `url("${avatarUrl(details)}")`} : undefined} onClick={(e)=>e.stopPropagation()}><div className="detail-modal-top-actions">
          {!details.is_admin_preview && <button className="modal-report" type="button" onClick={openCommunityReport} aria-label="Пожаловаться на сообщество" title="Пожаловаться"><CircleAlert size={18}/></button>}
          <button className="modal-close" onClick={()=>setDetails(null)} aria-label="Закрыть"><X size={18}/></button>
        </div><div className="detail-modal-scroll"><div className="detail-avatar">{avatarUrl(details)?<img src={avatarUrl(details)} alt=""/>:(details.title||'?').slice(0,1)}</div><div className="eyebrow">{categoryNames(details, categories)}</div><h2>{details.title}</h2><p className="detail-username">@{details.username}</p><p>{details.description || 'Описание не добавлено.'}</p><div className="detail-stats"><Metric icon={Trophy} value={fmt(details.rank)} label="Место"/><Metric icon={ThumbsUp} value={fmt(details.votes)} label="Голоса"/><Metric icon={Flame} value={`+${fmt(details.growth)}`} label="За неделю"/></div>{details.is_admin_preview ? <><div className="admin-detail-status"><span className={`status status-${details.status}`}>{STATUS[details.status]?.[0] || details.status}</span>{details.admin_action_reason && <small>Причина последнего действия: {details.admin_action_reason}</small>}</div>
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
          <div className="detail-actions admin-detail-actions"><button className="primary-button" onClick={()=>openCommunityTelegram(details)}>Открыть в Telegram <ExternalLink size={15}/></button>{!details.deleted_at && details.status !== 'deleted' && <button className="secondary-button" onClick={()=>openAdminEdit(details)}><Pencil size={15}/> Редактировать</button>}{(details.status === 'frozen' || details.status === 'deleted' || details.deleted_at) && <button className="approve-button" onClick={()=>adminRestore(details)}>Восстановить</button>}{!details.deleted_at && details.status === 'approved' && <button className="secondary-button" onClick={()=>adminFreeze(details)}>Заморозить</button>}{!details.deleted_at && details.status !== 'deleted' && <button className="secondary-button" onClick={()=>adminDelete(details)}>В архив</button>}{(details.deleted_at || details.status === 'deleted') && <button className="reject-button" onClick={()=>adminPurge(details)}>Удалить окончательно</button>}</div></> : <div className="detail-actions"><button className="primary-button" onClick={()=>changeVote(details.id)}>{votedIds.has(Number(details.id))?'Отменить голос':'Проголосовать'}</button><button className="secondary-button" onClick={()=>openCommunityTelegram(details)}>Открыть в Telegram <ExternalLink size={15}/></button>{details.website_url && <button className="secondary-button website-detail-button" onClick={()=>openExternalSite(details.website_url)}><ExternalLink size={15}/> Открыть сайт</button>}<button className={`secondary-button favorite-detail-button ${favoriteIds.has(Number(details.id)) ? 'favorite-selected' : ''}`} onClick={()=>changeFavorite(details.id)}><Bookmark size={16}/>{favoriteIds.has(Number(details.id))?'Убрать из избранного':'Добавить в избранное'}</button></div>}</div></section></div>}
    </>
  );
}
