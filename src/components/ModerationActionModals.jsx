import React from 'react';
import { X } from 'lucide-react';

export default function ModerationActionModals({ reportActionItem, setReportActionItem, reportActionChoice, setReportActionChoice, reportActionReason, setReportActionReason, resolveCommunityReport, communityAction, setCommunityAction, communityActionReason, setCommunityActionReason, communityActionSaving, submitCommunityAction }) {
  return (
    <>
      {reportActionItem && <div className="modal-backdrop" onClick={()=>setReportActionItem(null)}>
        <section className="confirm-modal moderation-action-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setReportActionItem(null)} aria-label="Закрыть"><X size={18}/></button>
          <div className="eyebrow">РЕШЕНИЕ ПО ЖАЛОБЕ</div>
          <h2>Жалоба принята. Что сделать с сообществом?</h2>
          <p>{reportActionItem.title}</p>
          <div className="report-action-options">
            <label><input type="radio" name="report-action" checked={reportActionChoice==='none'} onChange={()=>setReportActionChoice('none')}/> Ничего не делать — оставить сообщество как есть</label>
            <label><input type="radio" name="report-action" checked={reportActionChoice==='freeze'} onChange={()=>setReportActionChoice('freeze')}/> Заморозить — временно скрыть из каталога</label>
            <label><input type="radio" name="report-action" checked={reportActionChoice==='delete'} onChange={()=>setReportActionChoice('delete')}/> Удалить — переместить сообщество в архив. Его можно будет восстановить</label>
          </div>
          {reportActionChoice !== 'none' && <>
            <label>{reportActionChoice === 'freeze' ? 'Причина заморозки (обязательно)' : 'Причина удаления в архив (обязательно)'}</label>
            <textarea rows={3} maxLength={500} value={reportActionReason} onChange={(e)=>setReportActionReason(e.target.value)} placeholder="Обоснуй принятое решение (минимум 3 символа)"/>
          </>}
          <div className="queue-detail-actions">
            <button className="secondary-button" onClick={()=>setReportActionItem(null)}>Отмена</button>
            <button className={reportActionChoice==='delete'?'reject-button':'approve-button'} disabled={reportActionChoice!=='none' && reportActionReason.trim().length<3} onClick={()=>resolveCommunityReport(reportActionItem,'resolved',reportActionChoice,reportActionReason)}>{reportActionChoice==='delete'?'Переместить в архив':reportActionChoice==='freeze'?'Подтвердить заморозку':'Принять без изменений'}</button>
          </div>
        </section>
      </div>}
      {communityAction && <div className="modal-backdrop" onClick={()=>!communityActionSaving && setCommunityAction(null)}>
        <section className="confirm-modal moderation-action-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>!communityActionSaving && setCommunityAction(null)} aria-label="Закрыть"><X size={18}/></button>
          <h2>{communityAction.type==='freeze'?'Временно заморозить сообщество':communityAction.type==='restore'?'Восстановить сообщество':communityAction.type==='purge'?'Окончательно удалить сообщество':'Переместить сообщество в архив'}</h2>
          <p>{communityAction.item.title}</p>
          <label>{communityAction.type==='freeze'?'Причина заморозки':communityAction.type==='restore'?'Почему принято решение восстановить сообщество':communityAction.type==='purge'?'Причина окончательного удаления':'Причина перемещения в архив'} (обязательно)</label>
          <textarea rows={3} maxLength={500} value={communityActionReason} onChange={(e)=>setCommunityActionReason(e.target.value)} placeholder="Обоснуй решение (минимум 3 символа)"/>
          <div className="queue-detail-actions">
            <button className="secondary-button" disabled={communityActionSaving} onClick={()=>setCommunityAction(null)}>Отмена</button>
            <button className={communityAction.type==='delete'?'reject-button':'approve-button'} disabled={communityActionSaving || communityActionReason.trim().length<3} onClick={submitCommunityAction}>{communityActionSaving?'Сохраняем…':communityAction.type==='freeze'?'Заморозить':communityAction.type==='restore'?'Восстановить':communityAction.type==='purge'?'Удалить окончательно':'В архив'}</button>
          </div>
        </section>
      </div>}
    </>
  );
}
