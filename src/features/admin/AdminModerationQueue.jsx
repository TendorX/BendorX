import { Check, ChevronRight, X } from 'lucide-react';
import { EmptyState } from '../../components/common/AppOverlays.jsx';

export default function AdminModerationQueue({
  loadAdmin, loadMoreQueue, queue, queueHasMore, queueLoadingMore, notify, setReportReviewComment, setSelectedQueueItem,
  canModerate, moderateEdit, moderate, setRejecting, setRejectReason,
}) {
  return (
    <>
      <div className="section-head"><h3>Очередь модерации</h3><button className="text-action" onClick={()=>loadAdmin()}>Обновить</button></div>
      {queue.length ? queue.map(item => <article className={`queue-item ${item.type === 'report' ? 'queue-item-report' : ''}`} key={item.type + '-' + item.id}>
        <button className="queue-item-open" onClick={()=>{setReportReviewComment('');setSelectedQueueItem(item);}}>
          <span className="queue-item-topline"><b>{item.type === 'report' ? `Жалоба: ${item.title}` : item.title}</b><span className={`status ${item.type === 'report' ? 'status-report' : 'status-pending'}`}>{item.type === 'report' ? 'Жалоба' : item.type === 'edit' ? 'Изменение профиля' : 'Новая заявка'}</span></span>
          <small>{item.type === 'report' ? `@${item.username || 'ссылка не указана'} · ${item.category_label || item.category} · ${item.reporter || 'Пользователь Telegram'}` : `@${item.username || 'ссылка не указана'} · ${item.category || 'Без категории'} · ${item.owner || 'Пользователь Telegram'}`}</small>
          <p>{item.type === 'report' ? (item.report_description || 'Пользователь сообщил о нарушении в сообществе.') : item.type === 'edit' ? 'Владелец обновил данные опубликованного сообщества.' : (item.description || 'Описание не добавлено.')}</p>
          <span className="queue-open-hint">{item.type === 'report' ? 'Открыть жалобу' : 'Открыть подробности заявки'} <ChevronRight size={15}/></span>
        </button>
        {item.type !== 'report' && <div className="queue-actions">{canModerate && <><button className="approve-button" onClick={()=>item.type === 'edit' ? moderateEdit(item,'approved') : moderate(item,'approved')}><Check size={15}/> Одобрить</button><button className="reject-button" onClick={()=>{setSelectedQueueItem(null);setRejecting(item);setRejectReason('');}}><X size={15}/> Отклонить</button></>}</div>}
      </article>) : <EmptyState text="Очередь модерации пуста."/>}
      {queueHasMore && <div className="queue-load-more">
        <button className="text-action" disabled={queueLoadingMore} onClick={() => loadMoreQueue().catch((error) => notify(error.message || 'Не удалось загрузить следующую страницу очереди.'))}>
          {queueLoadingMore ? 'Загружаем…' : 'Загрузить ещё'}
        </button>
      </div>}
    </>
  );
}
