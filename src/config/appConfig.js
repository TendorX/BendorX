export const CFG = window.CFG || {};
export const supabase = CFG.url && CFG.anon ? createClient(CFG.url, CFG.anon, {
  auth: { persistSession: false, autoRefreshToken: false }
}) : null;
export const tg = window.Telegram?.WebApp;
export const API_URL = `${String(CFG.url || '').replace(/\/$/, '')}/functions/v1/api`;
export const STAFF = ['master_admin', 'admin', 'moderator', 'analyst'];
export const REPORT_CATEGORIES = [
  ['spam', 'Спам и навязчивая реклама'],
  ['scam', 'Мошенничество или обман'],
  ['impersonation', 'Фейковое сообщество или выдача себя за другое'],
  ['dangerous', 'Запрещённый или опасный контент'],
  ['harassment', 'Оскорбления и травля'],
  ['broken_link', 'Ссылка не работает или ведёт не туда'],
  ['other', 'Другая причина'],
];
export const STATUS = {
  pending: ['На модерации', 'pending'], approved: ['Опубликовано', 'approved'],
  rejected: ['Отклонено', 'rejected'], changes: ['Нужны исправления', 'changes'],
  hidden: ['Скрыто', 'hidden'], blocked: ['Заблокировано', 'blocked'], frozen: ['Заморожено', 'frozen'], deleted: ['Удалено', 'deleted'], draft: ['Черновик', 'draft']
};
export const CARD_THEMES = [{"id":"violet","label":"Фиолетовый","a":"#30245f","b":"#7655d9"},{"id":"ocean","label":"Океан","a":"#123b59","b":"#1689a8"},{"id":"sunset","label":"Закат","a":"#642b42","b":"#d66b54"},{"id":"emerald","label":"Изумруд","a":"#124c43","b":"#229b76"},{"id":"ruby","label":"Рубин","a":"#5c2037","b":"#bd4564"},{"id":"gold","label":"Золото","a":"#59421e","b":"#bd8a36"},{"id":"blue","label":"Синий","a":"#1c3268","b":"#456ed0"},{"id":"midnight","label":"Ночь","a":"#252b42","b":"#59627e"},{"id":"crimson","label":"Бордовый","a":"#4b1025","b":"#a8274e"},{"id":"coral","label":"Коралловый","a":"#78332d","b":"#ed8069"},{"id":"pink","label":"Розовый","a":"#702b58","b":"#dc70ae"},{"id":"lavender","label":"Лавандовый","a":"#40345f","b":"#a58be8"},{"id":"ice","label":"Ледяной","a":"#16485d","b":"#70c9df"},{"id":"turquoise","label":"Бирюзовый","a":"#07545a","b":"#20b9b0"},{"id":"lime","label":"Лаймовый","a":"#344b20","b":"#91b94a"},{"id":"forest","label":"Лесной","a":"#123a2b","b":"#43865b"},{"id":"amber","label":"Янтарный","a":"#60400e","b":"#d69b28"},{"id":"copper","label":"Медный","a":"#57301f","b":"#bd7047"},{"id":"graphite","label":"Графитовый","a":"#25282d","b":"#626b75"},{"id":"plum","label":"Сливовый","a":"#3f204e","b":"#9154a8"},{"id":"mint","label":"Мятный","a":"#205044","b":"#83cdb0"},{"id":"sand","label":"Песочный","a":"#55432d","b":"#c6a878"},{"id":"aurora","label":"Северное сияние","a":"#123b55","b":"#287c83","c":"#8a5cc2"},{"id":"galaxy","label":"Галактика","a":"#21133f","b":"#633b9b","c":"#d05b9c"},{"id":"tropical","label":"Тропики","a":"#064c48","b":"#13a58c","c":"#c5c84b"}];
