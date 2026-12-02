import React from 'react';
import { Flame, ThumbsUp, Trophy, X } from 'lucide-react';
import { CARD_THEMES } from '../constants/app.js';
import { categoryNames } from '../utils/categories.js';
import { Metric } from './AppStates.jsx';
import PromotionConfirmDialog from './PromotionConfirmDialog.jsx';

export default function PromotionDetail({ selected, confirm, confirming, categories, avatarUrl, fmt, foreverDraft, setForeverDraft, dayDelta, setDayDelta, finiteDays, setFiniteDays, setSelected, setConfirm, confirmAction }) {
  if (!selected) return null;
  const community=selected.community||{};
  const art=avatarUrl(community);
  const end=selected.ends_at?new Date(selected.ends_at):null;
  const adjustedEnd=(selected.ends_at?new Date(selected.ends_at).getTime():Date.now()+finiteDays*86400000)+dayDelta*86400000;

  return (
    <div className="modal-backdrop promotion-admin-detail-backdrop" onClick={()=>{if(!confirm&&!confirming)setSelected(null);}}>
      <section className={`detail-modal promotion-modal promotion-admin-manage-modal card-theme-${CARD_THEMES.some(theme=>theme.id===community.card_theme)?community.card_theme:"default"} ${art?"detail-modal-art":""}`} style={art?{"--community-art":`url("${art}")`}:undefined} onClick={e=>e.stopPropagation()}>
        <button className="modal-close" disabled={confirming} onClick={()=>setSelected(null)}><X size={18}/></button>
        <div className="detail-modal-scroll promotion-admin-manage-scroll">
          <div className="detail-avatar">{art?<img src={art} alt=""/>:(community.title||selected.channel_title||"?").slice(0,1).toUpperCase()}</div>
          <div className="eyebrow">{selected.community?categoryNames(community,categories):"РЕКЛАМНОЕ РАЗМЕЩЕНИЕ"}</div>
          <h2>{community.title||selected.channel_title||"Баннер"}</h2>
          {community.username&&<p className="detail-username">@{community.username}</p>}
          {community.description&&<p>{community.description}</p>}
          <div className="detail-stats"><Metric icon={Trophy} value={fmt(community.rank)} label="Место"/><Metric icon={ThumbsUp} value={fmt(community.votes)} label="Голоса"/><Metric icon={Flame} value={fmt(community.clicks)} label="Переходы"/></div>
          <div className="eyebrow">УПРАВЛЕНИЕ РАЗМЕЩЕНИЕМ</div>
          <div className="promotion-admin-summary">
            <span className={selected.status==="active"?"is-active":"is-inactive"}>{selected.status==="active"?"Активен":selected.status==="pending"?"Ожидает оплаты":selected.status==="preempted"?"Временно замещён":selected.status==="expired"?"Завершён":"Снят"}</span>
            <span>Переходы: {fmt(community.clicks||0)}</span>
          </div>
          {selected.status==="preempted" && <div className="promotion-admin-preempted-note">Этот баннер временно заменён платной рекламой. После окончания или снятия платного размещения он автоматически вернётся в слот № {selected.return_slot_number||"—"}. Срок собственного размещения на это время приостановлен.</div>}
          {selected.status==="active" && selected.allow_paid_replacement && <div className="promotion-admin-preempted-note">Для этого баннера разрешено временное замещение платной рекламой, если все места заняты.</div>}
          <div className="promotion-admin-dates">
            <div><small>Начало размещения</small><b>{selected.starts_at?new Date(selected.starts_at).toLocaleString("ru-RU"):"—"}</b></div>
            <div><small>Текущая дата окончания</small><b>{selected.ends_at?new Date(selected.ends_at).toLocaleString("ru-RU"):"Без срока"}</b></div>
            {selected.status==="active" && selected.ends_at && <div><small>Осталось сейчас</small><b>{Math.max(0,Math.ceil((new Date(selected.ends_at).getTime()-Date.now())/86400000))} дн.</b></div>}
          </div>
          {selected.status==="active" && <>
            <label>Корректировка срока</label>
            <div className="promotion-admin-adjust">
              <button type="button" aria-label="Убавить один день" disabled={foreverDraft} onClick={()=>setDayDelta(v=>v-1)}>−1</button>
              <div><b>{dayDelta>0?"+":""}{dayDelta} дн.</b><small>Изменение к текущей дате окончания</small></div>
              <button type="button" aria-label="Добавить один день" disabled={foreverDraft} onClick={()=>setDayDelta(v=>v+1)}>+1</button>
            </div>
            <div className="promotion-admin-quick-adjust">
              <button type="button" disabled={foreverDraft} onClick={()=>setDayDelta(v=>v-7)}>−7 дней</button>
              <button type="button" disabled={foreverDraft} onClick={()=>setDayDelta(v=>v-3)}>−3 дня</button>
              <button type="button" disabled={foreverDraft} onClick={()=>setDayDelta(v=>v+3)}>+3 дня</button>
              <button type="button" disabled={foreverDraft} onClick={()=>setDayDelta(v=>v+7)}>+7 дней</button>
            </div>
            <label htmlFor="promotion-admin-custom-days">Своя корректировка, дней</label>
            <input id="promotion-admin-custom-days" className="promotion-select" type="number" min="-3650" max="3650" step="1" disabled={foreverDraft} value={dayDelta} onChange={e=>setDayDelta(Math.max(-3650,Math.min(3650,Number(e.target.value)||0)))}/>
            {foreverDraft ? <div className="promotion-admin-forever-box">
              <b>Размещение без срока окончания</b>
              <small>Чтобы вернуть ограниченный срок, выключите этот режим и задайте количество дней.</small>
              <label>Новый срок после отключения «Навсегда»</label>
              <input className="promotion-select" type="number" min="1" max="3650" value={finiteDays} onChange={e=>setFiniteDays(Math.max(1,Math.min(3650,Number(e.target.value)||1)))}/>
            </div> : <div className="promotion-admin-preview">
              <small>Новая дата окончания</small>
              <b>{new Date(adjustedEnd).toLocaleString("ru-RU")}</b>
              <small>После изменения останется: {Math.max(0,Math.ceil(((selected.ends_at?new Date(selected.ends_at).getTime():Date.now())+dayDelta*86400000-Date.now())/86400000))} дн.</small>
            </div>}
            <button type="button" className={foreverDraft?"secondary-button full":"text-action promotion-admin-forever-toggle"} onClick={()=>{setForeverDraft(v=>!v);setDayDelta(0);}}>{foreverDraft?"Вернуть ограниченный срок":"Сделать навсегда"}</button>
            <button type="button" className="primary-button full promotion-admin-save" disabled={confirming||(!foreverDraft&&dayDelta===0&&Boolean(selected.ends_at))||(foreverDraft&&Number(selected.duration_days)===0&&!selected.ends_at)} onClick={()=>setConfirm({type:"save",title:"Сохранить изменения срока?",detail:foreverDraft?"Размещение станет бессрочным.":"Дата окончания изменится на "+new Date(adjustedEnd).toLocaleString("ru-RU")+"."})}>Сохранить изменения</button>
            <button type="button" className="secondary-button full promotion-admin-remove" onClick={()=>setConfirm({type:"remove",title:"Снять баннер с главной?",detail:"Баннер исчезнет из карусели, рекламное место освободится, а запись размещения будет удалена."})}>Снять с главной и удалить</button>
          </>}
          {selected.status==="preempted" && <button type="button" className="secondary-button full promotion-admin-remove" onClick={()=>setConfirm({type:"remove",title:"Удалить временно замещённый баннер?",detail:"Баннер больше не вернётся на главную после завершения платной рекламы."})}>Удалить баннер</button>}
        </div>
        <PromotionConfirmDialog confirm={confirm} confirming={confirming} onCancel={()=>setConfirm(null)} onConfirm={confirmAction}/>
      </section>
    </div>
  );
}
