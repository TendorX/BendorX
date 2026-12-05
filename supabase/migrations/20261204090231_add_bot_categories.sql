-- Bendor-X: dedicated categories for Telegram bots.
begin;

insert into public.categories (slug, title, icon, sort, active)
values
  ('bot-ai', 'AI и нейросети', '🤖', 200, true),
  ('bot-automation', 'Автоматизация и инструменты', '⚙️', 210, true),
  ('bot-games', 'Игры и развлечения', '🎮', 220, true),
  ('bot-shopping', 'Магазины и покупки', '🛍️', 230, true),
  ('bot-finance', 'Финансы и криптовалюта', '💰', 240, true),
  ('bot-education', 'Обучение и образование', '🎓', 250, true),
  ('bot-news', 'Новости и информация', '📰', 260, true),
  ('bot-support', 'Сервисы и поддержка', '🎧', 270, true),
  ('bot-media', 'Музыка и медиа', '🎵', 280, true),
  ('bot-security', 'Безопасность и полезные боты', '🛡️', 290, true)
on conflict (slug) do update
set title = excluded.title, icon = excluded.icon, sort = excluded.sort, active = true;

notify pgrst, 'reload schema';
commit;
