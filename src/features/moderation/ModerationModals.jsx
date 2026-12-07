import { CircleAlert, Send, ExternalLink, Users, MessageCircle, FileText, Check, X, ChevronRight, ChevronLeft, ShieldCheck, LoaderCircle } from 'lucide-react';

export default function ModerationModals({ selectedQueueItem, setSelectedQueueItem, CFG, canModerate, reportReviewComment, setReportReviewComment, setReportActionItem, setReportActionChoice, setReportActionReason, openTelegram, openTelegramUser, categoryLabel, moderateEdit, moderate, setRejecting, setRejectReason, resolveCommunityReport, reportOpen, details, setReportOpen, reportSubmitting, reportMode, startOwnerCommunityRequest, setReportMode, REPORT_CATEGORIES, reportCategory, setReportCategory, reportReason, setReportReason, submitCommunityReport, rejecting, rejectReason, reportActionItem, reportActionChoice, reportActionReason, communityAction, communityActionSaving, setCommunityAction, communityActionReason, setCommunityActionReason, submitCommunityAction }) {
  const proposedWebsiteUrl = selectedQueueItem?.proposed &&
    Object.prototype.hasOwnProperty.call(selectedQueueItem.proposed, 'website_url')
    ? selectedQueueItem.proposed.website_url
    : selectedQueueItem?.current?.website_url;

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
                  <div className="queue-edit-version">
                    <small>ТЕКУЩАЯ ВЕРСИЯ</small>
                    {selectedQueueItem.current?.avatar_path && <img className="queue-edit-avatar" src={CFG.url + '/storage/v1/object/public/community-media/' + selectedQueueItem.current.avatar_path} alt="Текущий аватар"/>}
                    <b>{selectedQueueItem.current?.title}</b>
                    <p>{selectedQueueItem.current?.description || 'Описание не добавлено.'}</p>
                    <small className="queue-edit-website">Сайт: {selectedQueueItem.current?.website_url ? <a href={selectedQueueItem.current.website_url} target="_blank" rel="noopener noreferrer">{selectedQueueItem.current.website_url}</a> : 'не указан'}</small>
                  </div>
                  <div className="queue-edit-version proposed">
                    <small>ПРЕДЛОЖЕННЫЕ ИЗМЕНЕНИЯ</small>
                    {selectedQueueItem.proposed?.avatar_path && <img className="queue-edit-avatar" src={CFG.url + '/storage/v1/object/public/community-media/' + selectedQueueItem.proposed.avatar_path} alt="Новый аватар"/>}
                    <b>{selectedQueueItem.proposed?.title}</b>
                    <p>{selectedQueueItem.proposed?.description || 'Описание не добавлено.'}</p>
                    <small className="queue-edit-website">Сайт: {proposedWebsiteUrl ? <a href={proposedWebsiteUrl} target="_blank" rel="noopener noreferrer">{proposedWebsiteUrl}</a> : 'не указан'}</small>
                    <small>Категории: {(selectedQueueItem.proposed?.category_ids || []).map(categoryLabel).join(', ')}</small>
                  </div>
                </div>}
                <div className="queue-detail-section">
                  <h3><FileText size={16}/> {selectedQueueItem.type === 'edit' ? 'Описание текущего профиля' : 'Описание'}</h3>
                  <p>{selectedQueueItem.description || 'Отправитель не добавил описание.'}</p>
                </div>
                <div className="queue-detail-grid">
                  <div><small>Категория</small><b>{selectedQueueItem.category || 'Не указана'}</b></div>
                  <div><small>Тип сообщества</small><b>{['channel','telegram_channel'].includes(String(selectedQueueItem.kind || '').toLowerCase()) ? 'Канал' : ['supergroup','group','chat'].includes(String(selectedQueueItem.kind || '').toLowerCase()) ? 'Группа / чат' : 'Тип не указан'}</b></div>
                  <div><small>Отправлено</small><b>{selectedQueueItem.at ? new Date(selectedQueueItem.at).toLocaleString('ru-RU') : 'Дата не указана'}</b></div>
                  <div><small>Теги</small><b>{Array.isArray(selectedQueueItem.tags) && selectedQueueItem.tags.length ? selectedQueueItem.tags.join(', ') : 'Нет тегов'}</b></div>
                </div>
                <div className="queue-detail-section">
                  <h3><Send size={16}/> Telegram-сообщество</h3>
                  <b className="queue-detail-username">@{selectedQueueItem.username || 'username не указан'}</b>
                  <button className="secondary-button full" disabled={!selectedQueueItem.username} onClick={()=>openTelegram(selectedQueueItem.username)}>Открыть канал в Telegram <ExternalLink size={15}/></button>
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
                    <button type="submit" className="reject-button full" disabled={reportSubmitting}>{reportSubmitting ? <><LoaderCircle className="spin" size={15}/> Отправляем…</> : <><Send size={15}/> Отправить жалобу</>}</button>
                  </form>
                  <p className="report-footnote">Жалоба поступит модераторам. Сообщество не будет удалено автоматически.</p>
                </>}
              </section>
            </div>}
            {rejecting && <div className="modal-backdrop" onClick={()=>setRejecting(null)}><section className="confirm-modal" onClick={(e)=>e.stopPropagation()}><button className="modal-close" onClick={()=>setRejecting(null)}><X size={18}/></button><h2>{rejecting.type === 'edit' ? 'Отклонить изменения профиля' : 'Отклонить публикацию'}</h2><p>{rejecting.title}</p><label>Причина (минимум 3 символа)</label><textarea rows={3} value={rejectReason} onChange={(e)=>setRejectReason(e.target.value)} placeholder="Укажи причину отказа"/><button className="reject-button full" disabled={rejectReason.trim().length<3} onClick={()=>rejecting.type === 'edit' ? moderateEdit(rejecting,'rejected',rejectReason) : moderate(rejecting,'rejected',rejectReason)}>Подтвердить отклонение</button></section></div>}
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
