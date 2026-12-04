import React from 'react';
import { Check, LoaderCircle, Send, X } from 'lucide-react';

export default function EditCommunityModal({ editing, draft, setDraft, submitting, setEditing, submit, categories, notify, adminReason, setAdminReason, imagePreview, avatarUrl, setImageFile, setImagePreview }) {
  if (!editing || !draft) return null;
  const visibleCategories = (categories || []).filter(item => draft.kind === 'bot' ? String(item.slug || '').startsWith('bot-') : !String(item.slug || '').startsWith('bot-'));
  return (
    <div className="modal-backdrop edit-community-backdrop" onClick={()=>!submitting && setEditing(null)}>
      <section className="edit-community-modal" onClick={e=>e.stopPropagation()}>
        <button className="modal-close" type="button" onClick={()=>setEditing(null)} aria-label="Закрыть"><X size={18}/></button>
        <div className="eyebrow">РЕДАКТИРОВАНИЕ СООБЩЕСТВА</div>
        <h2>Обновить профиль</h2>
        <p className="edit-community-intro">{editing.is_admin_edit ? 'Администратор может обновить профиль напрямую. Изменения сразу появятся в каталоге, а действие попадёт в историю и отчётную группу.' : 'Изменения сначала проверит модератор. До одобрения прежняя версия останется в каталоге, а голоса и рейтинг сохранятся.'}</p>
        <form onSubmit={submit}>
          <label>Название сообщества</label>
          <input required maxLength={80} value={draft.title} onChange={e=>setDraft(current=>({...current,title:e.target.value}))}/>
          <label>Описание</label>
          <textarea rows={4} maxLength={500} value={draft.description} onChange={e=>setDraft(current=>({...current,description:e.target.value}))} placeholder="Расскажи о сообществе"/>
          <label>Ссылка на сайт <small>(необязательно, только HTTPS)</small></label>
          <input type="url" inputMode="url" value={draft.website_url || ''} onChange={e=>setDraft(current=>({...current,website_url:e.target.value}))} placeholder="https://example.com"/>
          <small className="field-hint">После одобрения изменений в карточке появится кнопка «Открыть сайт».</small>
          <label>Тип сообщества</label>
          <div className="choice-row">
            <button type="button" className={draft.kind === 'channel' ? 'chosen' : ''} onClick={()=>setDraft(current=>({...current,kind:'channel',category_ids:[]}))}>Канал</button>
            <button type="button" className={draft.kind === 'group' ? 'chosen' : ''} onClick={()=>setDraft(current=>({...current,kind:'group',category_ids:[]}))}>Группа / чат</button>
            <button type="button" className={draft.kind === 'bot' ? 'chosen' : ''} onClick={()=>setDraft(current=>({...current,kind:'bot',category_ids:[]}))}>Бот</button>
          </div>
          <label>Категории <small>(от 1 до 3)</small></label>
          <div className="edit-category-grid">
            {visibleCategories.map(item=><label className={'edit-category-option ' + (draft.category_ids.includes(Number(item.id)) ? 'selected' : '')} key={item.id}>
              <input type="checkbox" checked={draft.category_ids.includes(Number(item.id))} onChange={()=>setDraft(current=>{
                const exists=current.category_ids.includes(Number(item.id));
                if(exists) return {...current,category_ids:current.category_ids.filter(id=>id!==Number(item.id))};
                if(current.category_ids.length>=3) { notify('Можно выбрать не более трёх категорий.'); return current; }
                return {...current,category_ids:[...current.category_ids,Number(item.id)]};
              })}/>
              <span>{item.icon || '•'} {item.title}</span>
            </label>)}
          </div>
          {editing.is_admin_edit && <><label>Причина изменения (обязательно)</label><textarea rows={2} maxLength={500} value={adminReason} onChange={e=>setAdminReason(e.target.value)} placeholder="Например: исправление ошибочного описания"/></>}
          <label>Фотография сообщества</label>
          <div className="edit-avatar-row">
            <div className="edit-avatar-preview">{imagePreview ? <img src={imagePreview} alt="Предпросмотр"/> : avatarUrl(editing) ? <img src={avatarUrl(editing)} alt="Текущая фотография"/> : (draft.title || '?').slice(0,1).toUpperCase()}</div>
            <div><input type="file" accept="image/*" onChange={e=>{const next=e.target.files?.[0] || null;setImageFile(next);setImagePreview(next ? URL.createObjectURL(next) : '');}}/><small>JPG, PNG или WEBP · до 8 МБ</small></div>
          </div>
          <div className="edit-community-actions">
            <button type="button" className="secondary-button" disabled={submitting} onClick={()=>setEditing(null)}>Отмена</button>
            <button type="submit" className="primary-button" disabled={submitting || (editing.is_admin_edit && adminReason.trim().length < 3)}>{submitting ? <><LoaderCircle className="spin" size={15}/> Сохраняем…</> : editing.is_admin_edit ? <><Check size={15}/> Сохранить изменения</> : <><Send size={15}/> Отправить на модерацию</>}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
