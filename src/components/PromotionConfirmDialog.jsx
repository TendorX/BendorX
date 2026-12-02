import React from 'react';

export default function PromotionConfirmDialog({ confirm, confirming, onCancel, onConfirm }) {
  if (!confirm) return null;
  return (
    <div className="promotion-admin-confirm-backdrop"><div className="promotion-admin-confirm">
      <div className="eyebrow">ПОДТВЕРЖДЕНИЕ ДЕЙСТВИЯ</div>
      <h3>{confirm.title}</h3>
      <p>{confirm.detail}</p>
      <div><button type="button" className="secondary-button" disabled={confirming} onClick={onCancel}>Отмена</button><button type="button" className="primary-button" disabled={confirming} onClick={onConfirm}>{confirming?"Выполняем…":confirm.type==="remove"?"Да, снять и удалить":"Подтвердить"}</button></div>
    </div></div>
  );
}
