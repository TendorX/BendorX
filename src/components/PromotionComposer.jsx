import React from 'react';
import { Check } from 'lucide-react';

export default function PromotionComposer({ adminItems, query, setQuery, communityId, setCommunityId, duration, setDuration, allowReplacement, setAllowReplacement, saving, activeCount, createPromotion, onClose }) {
  const matches = adminItems.filter(item=>{
    if(item.status!=="approved"||item.deleted_at) return false;
    const needle=query.trim().toLocaleLowerCase('ru').replace(/^@/,'');
    return !needle || [item.title,item.username,item.link].some(value=>String(value||'').toLocaleLowerCase('ru').includes(needle));
  });
  const selected = adminItems.find(item=>String(item.id)===String(communityId));

  return (
    <div className="promotion-admin-composer">
      <div><b>Добавить рекламу</b><small>Выберите одобренное сообщество и срок размещения</small></div>
      <div className="promotion-admin-community-picker">
        <input className="promotion-select" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по названию или @username…" aria-label="Поиск сообщества для баннера"/>
        <div className="promotion-admin-community-results">
          {matches.slice(0,100).map(item=><button type="button" key={item.id} className={String(communityId)===String(item.id)?"selected":""} onClick={()=>setCommunityId(String(item.id))}>
            <span>{item.title}</span><small>{item.username ? '@'+item.username : 'Без username'}</small>{String(communityId)===String(item.id) && <Check size={15}/>}
          </button>)}
          {!matches.length && <p className="promotion-admin-community-empty">Сообщества не найдены.</p>}
        </div>
        {communityId && <small className="promotion-admin-community-selected">Выбрано: {selected?.title || 'Сообщество'}</small>}
      </div>
      <select className="promotion-select" value={duration} onChange={e=>setDuration(e.target.value)}>
        <option value="1">1 день</option><option value="3">3 дня</option><option value="7">7 дней</option><option value="0">Навсегда</option>
      </select>
      <label className="promotion-admin-replacement-option">
        <input type="checkbox" checked={allowReplacement} onChange={e=>setAllowReplacement(e.target.checked)}/>
        <span><b>Разрешить временное замещение платной рекламой</b><small>Если все пять мест заняты, платный баннер сможет временно занять это место. После окончания или снятия рекламы Ваш баннер вернётся обратно.</small></span>
      </label>
      <div className="promotion-admin-composer-actions">
        <button type="button" className="secondary-button" onClick={onClose}>Отмена</button>
        <button type="button" className="primary-button" disabled={saving||!communityId||activeCount>=5} onClick={async()=>{if(await createPromotion())onClose();}}>{saving?"Добавление…":"Добавить баннер"}</button>
      </div>
    </div>
  );
}
