import {
  ArrowLeft, Check, Plus, X, Trophy, ThumbsUp, Flame
} from 'lucide-react';
import { CARD_THEMES } from '../../config/appConfig.js';
import { Metric } from '../../components/common/AppOverlays.jsx';

export default function AdminPromotionsSection({
  me, promotionAdminRows, setPromotionAdminOpen, setPromotionAdminAddOpen,
  loadPromotionAdmin, promotionAdminOpen, promotionAdminAddOpen,
  promotionAdminCommunityQuery, setPromotionAdminCommunityQuery, adminItems,
  promotionAdminCommunityId, setPromotionAdminCommunityId,
  promotionAdminDuration, setPromotionAdminDuration,
  promotionAdminAllowReplacement, setPromotionAdminAllowReplacement,
  promotionAdminSaving, createAdminPromotion, promotionAdminSelected,
  openPromotionAdminDetail, avatarUrl, categoryNames, fmt,
  promotionAdminConfirm, promotionAdminConfirming, setPromotionAdminConfirm,
  confirmPromotionAdminAction, promotionAdminDayDelta, setPromotionAdminDayDelta,
  promotionAdminForeverDraft, setPromotionAdminForeverDraft,
  promotionAdminFiniteDays, setPromotionAdminFiniteDays,
}) {
  return (
    <>
      {promotionAdminOpen && ["master_admin", "admin"].includes(me?.role) && <div className="promotion-admin-screen">
                <div className="promotion-admin-screen-head">
                  <button type="button" className="secondary-button" onClick={()=>{setPromotionAdminOpen(false);setPromotionAdminAddOpen(false);setPromotionAdminSelected(null);}}><ArrowLeft size={16}/> Назад</button>
                  <div><h2>Управление баннерами</h2><p>{promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).length} из 5 мест занято</p></div>
                  <button type="button" className="icon-button" onClick={()=>loadPromotionAdmin().catch(e=>notify(e.message))}><RefreshCw size={17}/></button>
                </div>
                {promotionAdminAddOpen && <div className="promotion-admin-composer">
                  <div><b>Добавить рекламу</b><small>Выберите одобренное сообщество и срок размещения</small></div>
                  <div className="promotion-admin-community-picker">
                    <input className="promotion-select" type="search" value={promotionAdminCommunityQuery} onChange={e=>setPromotionAdminCommunityQuery(e.target.value)} placeholder="Поиск по названию или @username…" aria-label="Поиск сообщества для баннера"/>
                    <div className="promotion-admin-community-results">
                      {adminItems.filter(item=>{
                        if(item.status!=="approved"||item.deleted_at) return false;
                        const needle=promotionAdminCommunityQuery.trim().toLocaleLowerCase('ru').replace(/^@/,'');
                        return !needle || [item.title,item.username,item.link].some(value=>String(value||'').toLocaleLowerCase('ru').includes(needle));
                      }).slice(0,100).map(item=><button type="button" key={item.id} className={String(promotionAdminCommunityId)===String(item.id)?"selected":""} onClick={()=>setPromotionAdminCommunityId(String(item.id))}>
                        <span>{item.title}</span><small>{item.username ? '@'+item.username : 'Без username'}</small>{String(promotionAdminCommunityId)===String(item.id) && <Check size={15}/>}
                      </button>)}
                      {!adminItems.some(item=>{
                        if(item.status!=="approved"||item.deleted_at) return false;
                        const needle=promotionAdminCommunityQuery.trim().toLocaleLowerCase('ru').replace(/^@/,'');
                        return !needle || [item.title,item.username,item.link].some(value=>String(value||'').toLocaleLowerCase('ru').includes(needle));
                      }) && <p className="promotion-admin-community-empty">Сообщества не найдены.</p>}
                    </div>
                    {promotionAdminCommunityId && <small className="promotion-admin-community-selected">Выбрано: {adminItems.find(item=>String(item.id)===String(promotionAdminCommunityId))?.title || 'Сообщество'}</small>}
                  </div>
                  <select className="promotion-select" value={promotionAdminDuration} onChange={e=>setPromotionAdminDuration(e.target.value)}>
                    <option value="1">1 день</option><option value="3">3 дня</option><option value="7">7 дней</option><option value="0">Навсегда</option>
                  </select>
                  <label className="promotion-admin-replacement-option">
                    <input type="checkbox" checked={promotionAdminAllowReplacement} onChange={e=>setPromotionAdminAllowReplacement(e.target.checked)}/>
                    <span><b>Разрешить временное замещение платной рекламой</b><small>Если все пять мест заняты, платный баннер сможет временно занять это место. После окончания или снятия рекламы Ваш баннер вернётся обратно.</small></span>
                  </label>
                  <div className="promotion-admin-composer-actions">
                    <button type="button" className="secondary-button" onClick={()=>setPromotionAdminAddOpen(false)}>Отмена</button>
                    <button type="button" className="primary-button" disabled={promotionAdminSaving||!promotionAdminCommunityId||promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).length>=5} onClick={async()=>{if(await createAdminPromotion())setPromotionAdminAddOpen(false);}}>{promotionAdminSaving?"Добавление…":"Добавить баннер"}</button>
                  </div>
                </div>}
                <div className="promotion-admin-slots">
                  {Array.from({length:5},(_,index)=>{
                    const slot=index+1;
                    const activeRows=promotionAdminRows.filter(row=>["active","pending"].includes(row.status)).sort((a,b)=>(Number(a.slot_number)||999)-(Number(b.slot_number)||999));
                    const row=activeRows.find(item=>Number(item.slot_number)===slot)||(!activeRows.some(item=>Number(item.slot_number)>0)&&activeRows[index])||null;
                    if(!row) return <button type="button" className="promotion-admin-slot promotion-admin-slot-empty" key={slot} onClick={()=>{setPromotionAdminAddOpen(true);setPromotionAdminCommunityId("");setPromotionAdminCommunityQuery("");}}>
                      <span className="promotion-admin-slot-plus"><Plus size={27}/></span><b>Место {slot}</b><small>Добавить рекламу</small>
                    </button>;
                    const title=row.community?.title||row.channel_title||"Сообщество";
                    const end=row.ends_at?new Date(row.ends_at):null;
                    const remaining=end?Math.max(0,end.getTime()-Date.now()):null;
                    return <button type="button" className="promotion-admin-slot promotion-admin-slot-filled" key={slot} onClick={()=>openPromotionAdminDetail(row)}>
                      <span className="promotion-admin-slot-image">{row.community?.avatar_path?<img src={avatarUrl(row.community)} alt=""/>:<b>{title.slice(0,1).toUpperCase()}</b>}</span>
                      <span className="promotion-admin-slot-number">МЕСТО {slot}</span>
                      <strong>{title}</strong>
                      <small>{row.status==="pending"?"Ожидает оплаты · ":""}{row.duration_days===0?"Навсегда":(row.duration_days||"—")+" дн."} · {end?"до "+end.toLocaleDateString("ru-RU"):"без срока"}</small>
                      <span className="promotion-admin-slot-clicks">Переходы: {fmt(row.community?.clicks||0)}</span>
                    </button>;
                  })}
                </div>
                {promotionAdminRows.some(row=>!["active","pending"].includes(row.status)) && <div className="promotion-admin-history">
                  <h3>История и временные замещения</h3>
                  {promotionAdminRows.filter(row=>!["active","pending"].includes(row.status)).map(row=><button type="button" key={row.id} onClick={()=>openPromotionAdminDetail(row)}><span>{row.community?.title||row.channel_title||"Сообщество"}</span><small>{row.status==="preempted"?"Временно замещён":row.status==="expired"?"Завершено":"Снято"}</small></button>)}
                </div>}
                {promotionAdminSelected && <div className="modal-backdrop promotion-admin-detail-backdrop" onClick={()=>{if(!promotionAdminConfirm&&!promotionAdminConfirming)setPromotionAdminSelected(null);}}><section className={`detail-modal promotion-modal promotion-admin-manage-modal card-theme-${CARD_THEMES.some(theme=>theme.id===promotionAdminSelected.community?.card_theme)?promotionAdminSelected.community.card_theme:"default"} ${avatarUrl(promotionAdminSelected.community||{})?"detail-modal-art":""}`} style={avatarUrl(promotionAdminSelected.community||{})?{"--community-art":`url("${avatarUrl(promotionAdminSelected.community||{})}")`}:undefined} onClick={e=>e.stopPropagation()}>
                  <button className="modal-close" disabled={promotionAdminConfirming} onClick={()=>setPromotionAdminSelected(null)}><X size={18}/></button>
                  <div className="detail-modal-scroll promotion-admin-manage-scroll">
                  <div className="detail-avatar">{avatarUrl(promotionAdminSelected.community||{})?<img src={avatarUrl(promotionAdminSelected.community||{})} alt=""/>:(promotionAdminSelected.community?.title||promotionAdminSelected.channel_title||"?").slice(0,1).toUpperCase()}</div>
                  <div className="eyebrow">{promotionAdminSelected.community?categoryNames(promotionAdminSelected.community):"РЕКЛАМНОЕ РАЗМЕЩЕНИЕ"}</div>
                  <h2>{promotionAdminSelected.community?.title||promotionAdminSelected.channel_title||"Баннер"}</h2>
                  {promotionAdminSelected.community?.username&&<p className="detail-username">@{promotionAdminSelected.community.username}</p>}
                  {promotionAdminSelected.community?.description&&<p>{promotionAdminSelected.community.description}</p>}
                  <div className="detail-stats"><Metric icon={Trophy} value={fmt(promotionAdminSelected.community?.rank)} label="Место"/><Metric icon={ThumbsUp} value={fmt(promotionAdminSelected.community?.votes)} label="Голоса"/><Metric icon={Flame} value={fmt(promotionAdminSelected.community?.clicks)} label="Переходы"/></div>
                  <div className="eyebrow">УПРАВЛЕНИЕ РАЗМЕЩЕНИЕМ</div>
                  <div className="promotion-admin-summary">
                    <span className={promotionAdminSelected.status==="active"?"is-active":"is-inactive"}>{promotionAdminSelected.status==="active"?"Активен":promotionAdminSelected.status==="pending"?"Ожидает оплаты":promotionAdminSelected.status==="preempted"?"Временно замещён":promotionAdminSelected.status==="expired"?"Завершён":"Снят"}</span>
                    <span>Переходы: {fmt(promotionAdminSelected.community?.clicks||0)}</span>
                  </div>
                  {promotionAdminSelected.status==="preempted" && <div className="promotion-admin-preempted-note">Этот баннер временно заменён платной рекламой. После окончания или снятия платного размещения он автоматически вернётся в слот № {promotionAdminSelected.return_slot_number||"—"}. Срок собственного размещения на это время приостановлен.</div>}
                  {promotionAdminSelected.status==="active" && promotionAdminSelected.allow_paid_replacement && <div className="promotion-admin-preempted-note">Для этого баннера разрешено временное замещение платной рекламой, если все места заняты.</div>}
                  <div className="promotion-admin-dates">
                    <div><small>Начало размещения</small><b>{promotionAdminSelected.starts_at?new Date(promotionAdminSelected.starts_at).toLocaleString("ru-RU"):"—"}</b></div>
                    <div><small>Текущая дата окончания</small><b>{promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).toLocaleString("ru-RU"):"Без срока"}</b></div>
                    {promotionAdminSelected.status==="active" && promotionAdminSelected.ends_at && <div><small>Осталось сейчас</small><b>{Math.max(0,Math.ceil((new Date(promotionAdminSelected.ends_at).getTime()-Date.now())/86400000))} дн.</b></div>}
                  </div>
                  {promotionAdminSelected.status==="active" && <>
                    <label>Корректировка срока</label>
                    <div className="promotion-admin-adjust">
                      <button type="button" aria-label="Убавить один день" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v-1)}>−1</button>
                      <div><b>{promotionAdminDayDelta>0?"+":""}{promotionAdminDayDelta} дн.</b><small>Изменение к текущей дате окончания</small></div>
                      <button type="button" aria-label="Добавить один день" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v+1)}>+1</button>
                    </div>
                    <div className="promotion-admin-quick-adjust">
                      <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v-7)}>−7 дней</button>
                      <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v-3)}>−3 дня</button>
                      <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v+3)}>+3 дня</button>
                      <button type="button" disabled={promotionAdminForeverDraft} onClick={()=>setPromotionAdminDayDelta(v=>v+7)}>+7 дней</button>
                    </div>
                    <label htmlFor="promotion-admin-custom-days">Своя корректировка, дней</label>
                    <input id="promotion-admin-custom-days" className="promotion-select" type="number" min="-3650" max="3650" step="1" disabled={promotionAdminForeverDraft} value={promotionAdminDayDelta} onChange={e=>setPromotionAdminDayDelta(Math.max(-3650,Math.min(3650,Number(e.target.value)||0)))}/>
                    {promotionAdminForeverDraft ? <div className="promotion-admin-forever-box">
                      <b>Размещение без срока окончания</b>
                      <small>Чтобы вернуть ограниченный срок, выключите этот режим и задайте количество дней.</small>
                      <label>Новый срок после отключения «Навсегда»</label>
                      <input className="promotion-select" type="number" min="1" max="3650" value={promotionAdminFiniteDays} onChange={e=>setPromotionAdminFiniteDays(Math.max(1,Math.min(3650,Number(e.target.value)||1)))}/>
                    </div> : <div className="promotion-admin-preview">
                      <small>Новая дата окончания</small>
                      <b>{new Date((promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).getTime():Date.now()+promotionAdminFiniteDays*86400000)+promotionAdminDayDelta*86400000).toLocaleString("ru-RU")}</b>
                      <small>После изменения останется: {Math.max(0,Math.ceil(((promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).getTime():Date.now())+promotionAdminDayDelta*86400000-Date.now())/86400000))} дн.</small>
                    </div>}
                    <button type="button" className={promotionAdminForeverDraft?"secondary-button full":"text-action promotion-admin-forever-toggle"} onClick={()=>{setPromotionAdminForeverDraft(v=>!v);setPromotionAdminDayDelta(0);}}>{promotionAdminForeverDraft?"Вернуть ограниченный срок":"Сделать навсегда"}</button>
                    <button type="button" className="primary-button full promotion-admin-save" disabled={promotionAdminConfirming||(!promotionAdminForeverDraft&&promotionAdminDayDelta===0&&Boolean(promotionAdminSelected.ends_at))||(promotionAdminForeverDraft&&Number(promotionAdminSelected.duration_days)===0&&!promotionAdminSelected.ends_at)} onClick={()=>setPromotionAdminConfirm({type:"save",title:"Сохранить изменения срока?",detail:promotionAdminForeverDraft?"Размещение станет бессрочным.":"Дата окончания изменится на "+new Date((promotionAdminSelected.ends_at?new Date(promotionAdminSelected.ends_at).getTime():Date.now()+promotionAdminFiniteDays*86400000)+promotionAdminDayDelta*86400000).toLocaleString("ru-RU")+"."})}>Сохранить изменения</button>
                    <button type="button" className="secondary-button full promotion-admin-remove" onClick={()=>setPromotionAdminConfirm({type:"remove",title:"Снять баннер с главной?",detail:"Баннер исчезнет из карусели, рекламное место освободится, а запись размещения будет удалена."})}>Снять с главной и удалить</button>
                  </>}
                  {promotionAdminSelected.status==="preempted" && <button type="button" className="secondary-button full promotion-admin-remove" onClick={()=>setPromotionAdminConfirm({type:"remove",title:"Удалить временно замещённый баннер?",detail:"Баннер больше не вернётся на главную после завершения платной рекламы."})}>Удалить баннер</button>}
                  </div>
                  {promotionAdminConfirm && <div className="promotion-admin-confirm-backdrop"><div className="promotion-admin-confirm">
                    <div className="eyebrow">ПОДТВЕРЖДЕНИЕ ДЕЙСТВИЯ</div>
                    <h3>{promotionAdminConfirm.title}</h3>
                    <p>{promotionAdminConfirm.detail}</p>
                    <div><button type="button" className="secondary-button" disabled={promotionAdminConfirming} onClick={()=>setPromotionAdminConfirm(null)}>Отмена</button><button type="button" className="primary-button" disabled={promotionAdminConfirming} onClick={confirmPromotionAdminAction}>{promotionAdminConfirming?"Выполняем…":promotionAdminConfirm.type==="remove"?"Да, снять и удалить":"Подтвердить"}</button></div>
                  </div></div>}
                </section></div>}
              </div>}
    </>
  );
}
