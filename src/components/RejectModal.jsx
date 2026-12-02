import React from 'react';
import { X } from 'lucide-react';

export default function RejectModal({ rejecting, setRejecting, rejectReason, setRejectReason, moderateEdit, moderate }) {
  if (!rejecting) return null;
  return (
    <div className="modal-backdrop" onClick={()=>setRejecting(null)}>
      <section className="confirm-modal" onClick={(e)=>e.stopPropagation()}>
        <button className="modal-close" onClick={()=>setRejecting(null)}><X size={18}/></button>
        <h2>{rejecting.type === 'edit' ? 'Отклонить изменения профиля' : 'Отклонить публикацию'}</h2>
        <p>{rejecting.title}</p>
        <label>Причина (минимум 3 символа)</label>
        <textarea rows={3} value={rejectReason} onChange={(e)=>setRejectReason(e.target.value)} placeholder="Укажи причину отказа"/>
        <button className="reject-button full" disabled={rejectReason.trim().length<3} onClick={()=>rejecting.type === 'edit' ? moderateEdit(rejecting,'rejected',rejectReason) : moderate(rejecting,'rejected',rejectReason)}>Подтвердить отклонение</button>
      </section>
    </div>
  );
}
