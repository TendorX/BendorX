export function supportStatusLabel(status) {
  return ({
    open: 'Ожидает ответа',
    in_progress: 'В работе',
    waiting_user: 'Нужен ваш ответ',
    resolved: 'Решено',
    closed: 'Закрыто',
  }[status] || 'Открыто');
}

export function supportCategoryLabel(category) {
  return ({
    account: 'Аккаунт и вход',
    community: 'Сообщества и публикации',
    payments: 'Оплата и продвижение',
    technical: 'Техническая проблема',
    other: 'Другое',
  }[category] || 'Другое');
}
