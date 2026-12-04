import React from 'react';
import { Check, CircleAlert, ExternalLink, FileText, MessageCircle, Send, Users, X } from 'lucide-react';

export default function QueueDetailModal({ selectedQueueItem, setSelectedQueueItem, CFG, canModerate, reportReviewComment, setReportReviewComment, setReportActionItem, setReportActionChoice, setReportActionReason, resolveCommunityReport, categories, categoryLabel, openTelegram, openTelegramUser, moderateEdit, moderate, setRejecting, setRejectReason }) {
  return (
    <>
      {selectedQueueItem && <div className="modal-backdrop queue-detail-backdrop" onClick={()=>setSelectedQueueItem(null)}>
        <section className="queue-detail-modal" onClick={(e)=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setSelectedQueueItem(null)} aria-label="Закрыть"><X size={18}/></button>
          {selectedQueueItem.type === 'report' ? <>
            <div className="eyebrow">ЖАЛОБА НА СООБЩЕСТВО · №{selectedQueueItem.report_id || selectedQueueItem.id}</div>
            <div className="queue-channel-preview">
              {selectedQueueItem.avatar_path ? <img src={`${CFG.url}/storage/v1/object/public/community-media/${selectedQueueItem.avatar_path}`} alt={`Фотография сообщества ${selectedQueueItem.title}`}/> : <div className="queue-channel-preview-fallback">{(selectedQueueItem.title || '?').slice(0,1).toUpperCase()}</div>}
              <div><h2>{selectedQueueItem.title}</h2><small>{selectedQueueItem.username ? '@' + selectedQueueItem.username : 'Telegram-сообщество'}</small></div>
            </div>
            <span className="status status-report">Жалоба ожидает рассмотрения</span>
            <div className="queue-detail-section">
              <h3><CircleAlert size={16}/> Причина жалобы</h3>
              <b>{selectedQueueItem.category_label || selectedQueueItem.category || 'Не указана'}</b>
              <p>{selectedQueueItem.report_description || 'Дополнительное описание не указано.'}</p>
            </div>
            <div className="queue-detail-grid">
              <div><small>Сообщество №</small><b>{selectedQueueItem.community_id}</b></div>
              <div><small>Получена</small><b>{selectedQueueItem.at ? new Date(selectedQueueItem.at).toLocaleString('ru-RU') : 'Дата не указана'}</b></div>
            </div>
            <div className="queue-detail-section">
              <h3><Send size={16}/> Telegram-сообщество</h3>
              <b className="queue-detail-username">@{selectedQueueItem.username || 'username не указан'}</b>
              <button className="secondary-button full" disabled={!selectedQueueItem.username} onClick={()=>openTelegram(selectedQueueItem.username)}>Открыть сообщество в Telegram <ExternalLink size={15}/></button>
            </div>
            <div className="queue-detail-section queue-sender-section">
              <h3><Users size={16}/> Кто отправил жалобу</h3>
              <div className="queue-sender-card">
                <span className="queue-sender-avatar">{selectedQueueItem.reporter_photo_url ? <img src={selectedQueueItem.reporter_photo_url} alt="" referrerPolicy="no-referrer"/> : (selectedQueueItem.reporter || 'П').slice(0,1).toUpperCase()}</span>
                <span><b>{selectedQueueItem.reporter || 'Пользователь Telegram'}</b><small>{selectedQueueItem.reporter_username ? '@' + String(selectedQueueItem.reporter_username).replace(/^@/,'') : 'Telegram username не указан'}</small>{selectedQueueItem.reporter_tid && <small>ID: {selectedQueueItem.reporter_tid}</small>}</span>
              </div>
              <button className="secondary-button full" disabled={!selectedQueueItem.reporter_username && !selectedQueueItem.reporter_tid} onClick={()=>openTelegramUser(selectedQueueItem.reporter_username,selectedQueueItem.reporter_tid)}>Открыть профиль отправителя <ExternalLink size={15}/></button>
            </div>
            {canModerate && <>
              <div className="queue-detail-section report-review-comment">
                <h3><MessageCircle size={16}/> Комментарий модератора <small>необязательно</small></h3>
                <textarea value={reportReviewComment} maxLength={500} onChange={(e)=>setReportReviewComment(e.target.value)} placeholder="Добавь пояснение к решению, если нужно…" />
                <span>{reportReviewComment.length}/500</span>
              </div>
              <div className="queue-detail-actions">
                <button className="approve-button" onClick={()=>{setReportActionItem(selectedQueueItem);setReportActionChoice('none');setReportActionReason('');setSelectedQueueItem(null);}}><Check size={16}/> Принять жалобу</button>
                <button className="reject-button" onClick={()=>resolveCommunityReport(selectedQueueItem,'dismissed')}><X size={16}/> Отклонить жалобу</button>
              </div>
            </>}
          </> : <>
          <div className="eyebrow">{selectedQueueItem.type === "edit" ? "ИЗМЕНЕНИЕ ПРОФИЛЯ" : "ЗАЯВКА НА МОДЕРАЦИЮ"} · №{selectedQueueItem.id}</div>
          <div className="queue-channel-preview">
            {selectedQueueItem.avatar_path
              ? <img src={`${CFG.url}/storage/v1/object/public/community-media/${selectedQueueItem.avatar_path}`} alt={`Фотография канала ${selectedQueueItem.title}`} />
              : <div className="queue-channel-preview-fallback">{(selectedQueueItem.title || '?').slice(0, 1).toUpperCase()}</div>}
            <div><h2>{selectedQueueItem.title}</h2><small>{selectedQueueItem.username ? '@' + selectedQueueItem.username : 'Telegram-сообщество'}</small></div>
          </div>
          <span className="status status-pending">{selectedQueueItem.type === 'edit' ? 'Изменение опубликованного профиля' : 'На модерации'}</span>
          {selectedQueueItem.type === 'edit' && <div className="queue-edit-comparison">
            <div className="queue-edit-version"><small>ТЕКУЩАЯ ВЕРСИЯ</small>{selectedQueueItem.current?.avatar_path && <img className="queue-edit-avatar" src={CFG.url + '/storage/v1/object/public/community-media/' + selectedQueueItem.current.avatar_path} alt="Текущий аватар"/>}<b>{selectedQueueItem.current?.title}</b><p>{selectedQueueItem.current?.description || 'Описание не добавлено.'}</p></div>
            <div className="queue-edit-version proposed"><small>ПРЕДЛОЖЕННЫЕ ИЗМЕНЕНИЯ</small>{selectedQueueItem.proposed?.avatar_path && <img className="queue-edit-avatar" src={CFG.url + '/storage/v1/object/public/community-media/' + selectedQueueItem.proposed.avatar_path} alt="Новый аватар"/>}<b>{selectedQueueItem.proposed?.title}</b><p>{selectedQueueItem.proposed?.description || 'Описание не добавлено.'}</p><small>Категории: {(selectedQueueItem.proposed?.category_ids || []).map((id) => categoryLabel(id, categories)).join(', ')}</small></div>
          </div>}
          <div className="queue-detail-section">
            <h3><FileText size={16}/> {selectedQueueItem.type === 'edit' ? 'Описание текущего профиля' : 'Описание'}</h3>
            <p>{selectedQueueItem.description || 'Отправитель не добавил описание.'}</p>
          </div>
          <div className="queue-detail-grid">
            <div><small>Категория</small><b>{selectedQueueItem.category || 'Не указана'}</b></div>
            <div><small>Тип сообщества</small><b>{String(selectedQueueItem.kind || '').toLowerCase() === 'bot' ? 'Бот' : ['channel','telegram_channel'].includes(String(selectedQueueItem.kind || '').toLowerCase()) ? 'Канал' : ['supergroup','group','chat'].includes(String(selectedQueueItem.kind || '').toLowerCase()) ? 'Группа / чат' : 'Тип не указан'}</b></div>
            <div><small>Отправлено</small><b>{selectedQueueItem.at ? new Date(selectedQueueItem.at).toLocaleString('ru-RU') : 'Дата не указана'}</b></div>
            <div><small>Теги</small><b>{Array.isArray(selectedQueueItem.tags) && selectedQueueItem.tags.length ? selectedQueueItem.tags.join(', ') : 'Нет тегов'}</b></div>
          </div>
          <div className="queue-detail-section">
            <h3><Send size={16}/> Telegram-сообщество</h3>
            <b className="queue-detail-username">@{selectedQueueItem.username || 'username не указан'}</b>
            <button className="secondary-button full" disabled={!selectedQueueItem.username} onClick={()=>openTelegram(selectedQueueItem.username)}>Открыть в Telegram <ExternalLink size={15}/></button>
          </div>
          <div className="queue-detail-section queue-sender-section">
            <h3><Users size={16}/> Кто отправил заявку</h3>
            <div className="queue-sender-card">
              <span className="queue-sender-avatar">{selectedQueueItem.owner_photo_url ? <img src={selectedQueueItem.owner_photo_url} alt="" referrerPolicy="no-referrer"/> : (selectedQueueItem.owner || 'П').slice(0,1).toUpperCase()}</span>
              <span><b>{selectedQueueItem.owner || 'Пользователь Telegram'}</b><small>{selectedQueueItem.owner_username ? '@' + String(selectedQueueItem.owner_username).replace(/^@/,'') : 'Telegram username не указан'}</small>{selectedQueueItem.owner_tid && <small>ID: {selectedQueueItem.owner_tid}</small>}</span>
            </div>
            <button className="secondary-button full" disabled={!selectedQueueItem.owner_username && !selectedQueueItem.owner_tid} onClick={()=>openTelegramUser(selectedQueueItem.owner_username,selectedQueueItem.owner_tid)}>Открыть профиль отправителя <ExternalLink size={15}/></button>
            {!selectedQueueItem.owner_username && !selectedQueueItem.owner_tid && <p className="queue-profile-hint">Данные профиля появятся после применения SQL-миграции в Supabase.</p>}
          </div>
          {canModerate && <div className="queue-detail-actions">
            <button className="approve-button" onClick={()=>selectedQueueItem.type === 'edit' ? moderateEdit(selectedQueueItem,'approved') : moderate(selectedQueueItem,'approved')}><Check size={16}/> {selectedQueueItem.type === 'edit' ? 'Применить изменения' : 'Одобрить заявку'}</button>
            <button className="reject-button" onClick={()=>{setRejecting(selectedQueueItem);setSelectedQueueItem(null);setRejectReason('');}}><X size={16}/> Отклонить</button>
          </div>}

          </>}
        </section>
      </div>}
    </>
  );
}
