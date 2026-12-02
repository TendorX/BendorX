import React from 'react';
import { ChevronLeft, ChevronRight, CircleAlert, Flag, LoaderCircle, Send, ShieldCheck, X } from 'lucide-react';
import { REPORT_CATEGORIES } from '../constants/app.js';

export default function CommunityReportModal({ reportOpen, details, reportSubmitting, setReportOpen, reportMode, setReportMode, startOwnerCommunityRequest, reportCategory, setReportCategory, reportReason, setReportReason, submitCommunityReport }) {
  return (
    <>
      {reportOpen && details && <div className="modal-backdrop report-modal-backdrop" onClick={()=>!reportSubmitting && setReportOpen(false)}>
        <section className="report-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" type="button" onClick={()=>setReportOpen(false)} disabled={reportSubmitting} aria-label="Закрыть"><X size={18}/></button>
          {reportMode === 'choose' ? <>
            <div className="eyebrow"><CircleAlert size={14}/> СООБЩЕСТВО</div>
            <h2>Что Вы хотите сделать?</h2>
            <p className="report-intro">{details.title}</p>
            <div className="report-choice-list">
              <button type="button" className="report-choice-card report-choice-owner" onClick={startOwnerCommunityRequest}>
                <span className="report-choice-icon"><ShieldCheck size={21}/></span>
                <span className="report-choice-copy"><b>Я владелец сообщества</b><small>Сообщество опубликовано без моего разрешения. Хочу подтвердить свои права.</small></span>
                <ChevronRight size={18}/>
              </button>
              <button type="button" className="report-choice-card report-choice-complaint" onClick={()=>setReportMode('report')}>
                <span className="report-choice-icon"><Flag size={21}/></span>
                <span className="report-choice-copy"><b>Пожаловаться на сообщество</b><small>Сообщить о спаме, мошенничестве или нарушении правил.</small></span>
                <ChevronRight size={18}/>
              </button>
            </div>
          </> : <>
            <button type="button" className="report-back-button" onClick={()=>setReportMode('choose')} disabled={reportSubmitting}><ChevronLeft size={15}/> Назад</button>
            <div className="eyebrow"><CircleAlert size={14}/> ЖАЛОБА НА СООБЩЕСТВО</div>
            <h2>Что не так с этим сообществом?</h2>
            <p className="report-intro">{details.title}</p>
            <form onSubmit={submitCommunityReport}>
              <label htmlFor="report-category">Причина жалобы</label>
              <select id="report-category" value={reportCategory} onChange={(e)=>setReportCategory(e.target.value)}>
                {REPORT_CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}
              </select>
              {reportCategory === 'other' && <>
                <label htmlFor="report-reason">Опишите проблему</label>
                <textarea id="report-reason" rows={4} maxLength={500} value={reportReason} onChange={(e)=>setReportReason(e.target.value)} placeholder="Расскажите, что именно нарушает правила…"/>
                <small className="report-counter">{reportReason.length}/500</small>
              </>}
              <button type="submit" className="reject-button full" disabled={reportSubmitting || (reportCategory === 'other' && reportReason.trim().length < 3)}>{reportSubmitting ? <><LoaderCircle className="spin" size={15}/> Отправляем…</> : <><Send size={15}/> Отправить жалобу</>}</button>
            </form>
            <p className="report-footnote">Жалоба поступит модераторам. Сообщество не будет удалено автоматически.</p>
          </>}
        </section>
      </div>}
    </>
  );
}
