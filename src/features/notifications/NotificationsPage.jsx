import { Bell, LoaderCircle, Trash2 } from 'lucide-react';
import { EmptyState, TelegramGate } from '../../components/common/AppOverlays.jsx';

/** Центр уведомлений пользователя. */
export default function NotificationsPage({
  PageHeader,
  initData,
  unreadNotes,
  notesDeleting,
  deleteAllNotes,
}) {
  return (
    <>
      <PageHeader
        title="Центр уведомлений"
        subtitle="Новости о статусах твоих публикаций и действиях модерации."
        action={(
          <button
            className="icon-button notes-trash-trigger"
            aria-label="Удалить все уведомления"
            title="Удалить все уведомления"
            disabled={notesDeleting || !unreadNotes.length}
            onClick={deleteAllNotes}
          >
            {notesDeleting ? <LoaderCircle className="spin" size={20}/> : <Trash2 size={20}/>}
          </button>
        )}
      />
      {!initData ? <TelegramGate/> : (
        <div className="notifications-page">
          <div className="notes-list">
            {unreadNotes.length ? unreadNotes.map((note, index) => (
              <div className={`note-card ${note.read_at ? 'is-read' : ''}`} key={note.id || `${note.at}-${index}`}>
                <Bell size={16}/>
                <div>
                  <b>{note.title}</b>
                  <p>{note.body}</p>
                  <small>{note.at ? new Date(note.at).toLocaleString('ru-RU') : ''}{note.read_at ? ' · Прочитано' : ''}</small>
                </div>
              </div>
            )) : <EmptyState text="Уведомлений пока нет."/>}
          </div>
        </div>
      )}
    </>
  );
}
