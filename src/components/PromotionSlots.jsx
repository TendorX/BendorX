import React from 'react';
import { Plus } from 'lucide-react';

export default function PromotionSlots({ rows, fmt, avatarUrl, onAdd, onOpen }) {
  const activeRows = rows.filter(row=>["active","pending"].includes(row.status)).sort((a,b)=>(Number(a.slot_number)||999)-(Number(b.slot_number)||999));

  return (
    <>
      <div className="promotion-admin-slots">
        {Array.from({length:5},(_,index)=>{
          const slot=index+1;
          const row=activeRows.find(item=>Number(item.slot_number)===slot)||(!activeRows.some(item=>Number(item.slot_number)>0)&&activeRows[index])||null;
          if(!row) return <button type="button" className="promotion-admin-slot promotion-admin-slot-empty" key={slot} onClick={onAdd}>
            <span className="promotion-admin-slot-plus"><Plus size={27}/></span><b>Место {slot}</b><small>Добавить рекламу</small>
          </button>;
          const title=row.community?.title||row.channel_title||"Сообщество";
          const end=row.ends_at?new Date(row.ends_at):null;
          return <button type="button" className="promotion-admin-slot promotion-admin-slot-filled" key={slot} onClick={()=>onOpen(row)}>
            <span className="promotion-admin-slot-image">{row.community?.avatar_path?<img src={avatarUrl(row.community)} alt=""/>:<b>{title.slice(0,1).toUpperCase()}</b>}</span>
            <span className="promotion-admin-slot-number">МЕСТО {slot}</span>
            <strong>{title}</strong>
            <small>{row.status==="pending"?"Ожидает оплаты · ":""}{row.duration_days===0?"Навсегда":(row.duration_days||"—")+" дн."} · {end?"до "+end.toLocaleDateString("ru-RU"):"без срока"}</small>
            <span className="promotion-admin-slot-clicks">Переходы: {fmt(row.community?.clicks||0)}</span>
          </button>;
        })}
      </div>
      {rows.some(row=>!["active","pending"].includes(row.status)) && <div className="promotion-admin-history">
        <h3>История и временные замещения</h3>
        {rows.filter(row=>!["active","pending"].includes(row.status)).map(row=><button type="button" key={row.id} onClick={()=>onOpen(row)}><span>{row.community?.title||row.channel_title||"Сообщество"}</span><small>{row.status==="preempted"?"Временно замещён":row.status==="expired"?"Завершено":"Снято"}</small></button>)}
      </div>}
    </>
  );
}
