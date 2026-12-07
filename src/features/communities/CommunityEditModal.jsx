import { X, Check, Send, LoaderCircle } from 'lucide-react';

export default function CommunityEditModal({ editingPublication, editDraft, setEditingPublication, editSubmitting, submitCommunityEdit, adminEditReason, setAdminEditReason, categories, setEditDraft, notify, editImagePreview, avatarUrl, setEditImageFile, setEditImagePreview }) {
  const visibleCategories = (categories || []).filter((item) => editDraft?.kind === 'bot' ? String(item.slug || '').startsWith('bot-') : !String(item.slug || '').startsWith('bot-'));
  return (
    <>
      {editingPublication && editDraft && <div className="modal-backdrop edit-community-backdrop" onClick={()=>!editSubmitting && setEditingPublication(null)}>
              <section className="edit-community-modal" onClick={(e)=>e.stopPropagation()}>
                <button className="modal-close" type="button" onClick={()=>setEditingPublication(null)} aria-label="Закрыть"><X size={18}/></button>
                <div className="eyebrow">РЕДАКТИРОВАНИЕ СООБЩЕСТВА</div>
                <h2>Обновить профиль</h2>
                <p className="edit-community-intro">{editingPublication.is_admin_edit ? 'Администратор может обновить профиль напрямую. Изменения сразу появятся в каталоге, а действие попадёт в историю и отчётную группу.' : 'Изменения сначала проверит модератор. До одобрения прежняя версия останется в каталоге, а голоса и рейтинг сохранятся.'}</p>
                <form onSubmit={submitCommunityEdit}>
                  <label>Название сообщества</label>
                  <input required maxLength={80} value={editDraft.title} onChange={(e)=>setEditDraft((current)=>({...current,title:e.target.value}))}/>
                  <label>Описание</label>
                  <textarea rows={4} maxLength={500} value={editDraft.description} onChange={(e)=>setEditDraft((current)=>({...current,description:e.target.value}))} placeholder="Расскажи о сообществе"/>
                  <label>Ссылка на сайт <small>(необязательно, только HTTPS)</small></label>
                  <input type="url" inputMode="url" value={editDraft.website_url || ''} onChange={(e)=>setEditDraft((current)=>({...current,website_url:e.target.value}))} placeholder="https://example.com"/>
                  <small className="field-hint">После одобрения изменений в карточке появится кнопка «Открыть сайт».</small>
                  <label>Тип сообщества</label>
                  <div className="choice-row">
                    <button type="button" className={editDraft.kind === 'channel' ? 'chosen' : ''} onClick={()=>setEditDraft((current)=>({...current,kind:'channel',category_ids:[]}))}>Канал</button>
                    <button type="button" className={editDraft.kind === 'group' ? 'chosen' : ''} onClick={()=>setEditDraft((current)=>({...current,kind:'group',category_ids:[]}))}>Группа / чат</button>
                    <button type="button" className={editDraft.kind === 'bot' ? 'chosen' : ''} onClick={()=>setEditDraft((current)=>({...current,kind:'bot',category_ids:[]}))}>Бот</button>
                  </div>
                  <label>Категории <small>(от 1 до 3)</small></label>
                  <div className="edit-category-grid">
                    {visibleCategories.map((item)=><label className={'edit-category-option ' + (editDraft.category_ids.includes(Number(item.id)) ? 'selected' : '')} key={item.id}>
                      <input type="checkbox" checked={editDraft.category_ids.includes(Number(item.id))} onChange={()=>setEditDraft((current)=>{
                        const exists=current.category_ids.includes(Number(item.id));
                        if(exists) return {...current,category_ids:current.category_ids.filter((id)=>id!==Number(item.id))};
                        if(current.category_ids.length>=3) { notify('Можно выбрать не более трёх категорий.'); return current; }
                        return {...current,category_ids:[...current.category_ids,Number(item.id)]};
                      })}/>
                      <span>{item.icon || '•'} {item.title}</span>
                    </label>)}
                  </div>
                  {editingPublication.is_admin_edit && <><label>Причина изменения (обязательно)</label><textarea rows={2} maxLength={500} value={adminEditReason} onChange={(e)=>setAdminEditReason(e.target.value)} placeholder="Например: исправление ошибочного описания"/></>}
                  <label>Фотография сообщества</label>
                  <div className="edit-avatar-row">
                    <div className="edit-avatar-preview">{editImagePreview ? <img src={editImagePreview} alt="Предпросмотр"/> : avatarUrl(editingPublication) ? <img src={avatarUrl(editingPublication)} alt="Текущая фотография"/> : (editDraft.title || '?').slice(0,1).toUpperCase()}</div>
                    <div><input type="file" accept="image/*" onChange={(e)=>{const next=e.target.files?.[0] || null;setEditImageFile(next);setEditImagePreview(next ? URL.createObjectURL(next) : '');}}/><small>JPG, PNG или WEBP · до 8 МБ</small></div>
                  </div>
                  <div className="edit-community-actions">
                    <button type="button" className="secondary-button" disabled={editSubmitting} onClick={()=>setEditingPublication(null)}>Отмена</button>
                    <button type="submit" className="primary-button" disabled={editSubmitting || (editingPublication.is_admin_edit && adminEditReason.trim().length < 3)}>{editSubmitting ? <><LoaderCircle className="spin" size={15}/> Сохраняем…</> : editingPublication.is_admin_edit ? <><Check size={15}/> Сохранить изменения</> : <><Send size={15}/> Отправить на модерацию</>}</button>
                  </div>
                </form>
              </section>
            </div>}
    </>
  );
}
