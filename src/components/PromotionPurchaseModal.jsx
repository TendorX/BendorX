import React from 'react';
import { Star, X } from 'lucide-react';
import { TelegramGate } from './AppStates.jsx';

export default function PromotionPurchaseModal({ open, setOpen, initData, communityId, setCommunityId, communities, duration, setDuration, purchasing, startPurchase }) {
  if (!open) return null;
  const approved=communities.filter(item=>item.status==='approved');
  return (
    <div className="modal-backdrop" onClick={()=>setOpen(false)}>
      <section className="promotion-modal" onClick={e=>e.stopPropagation()}>
        <button className="modal-close" onClick={()=>setOpen(false)} aria-label="Закрыть"><X size={18}/></button>
        <div className="eyebrow"><Star size={13}/> ПРОДВИЖЕНИЕ ЗА TELEGRAM STARS</div>
        <h2>Разместить баннер на главной</h2>
        <p className="promotion-modal-copy">'Выберите своё опубликованное сообщество и срок продвижения.'</p>
        {!initData ? <TelegramGate/> : <>
          <label>Моё сообщество</label>
          <select className="promotion-select" value={communityId} onChange={e=>setCommunityId(e.target.value)}>
            <option value="">Выберите опубликованное сообщество</option>
            {approved.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <label>Срок размещения</label>
          <div className="promotion-duration-row">{[['1','1 день','50'],['3','3 дня','120'],['7','7 дней','250']].map(([value,label,price])=><button type="button" key={value} className={duration===value?'active':''} onClick={()=>setDuration(value)}><span>{label}</span><b>{price} ⭐</b></button>)}</div>
          {!approved.length && <p className="promotion-modal-copy">Сначала добавьте сообщество и дождитесь одобрения модератора. После этого оно появится здесь.</p>}
          <button className="primary-button full" onClick={startPurchase} disabled={purchasing || !communityId || !approved.some(item=>Number(item.id)===Number(communityId))}>{purchasing ? 'Создаём счёт…' : <>Оплатить {({1:50,3:120,7:250})[Number(duration)]} <Star size={15} fill="currentColor"/></>}</button>
        </>}
      </section>
    </div>
  );
}
