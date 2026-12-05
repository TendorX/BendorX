# Карта API-действий Bendor-X

Точка входа: `supabase/functions/api/index.ts`. Клиент отправляет JSON с полем `action`; сервер проверяет Telegram initData, подписку и права доступа, затем выполняет соответствующий сценарий.

## Публичный каталог и продвижение

- `check_subscription` — проверка доступа к каналу.
- `community_website` — получить внешнюю ссылку сообщества.
- `active_promotions` — активные рекламные размещения.
- `promotion_invoice` — подготовить счёт Telegram Stars.

## Профиль и взаимодействие с сообществами

Профиль, голоса, избранное и переходы: `supabase/functions/api/handlers/community-actions.ts`.

Превью Telegram: `supabase/functions/api/handlers/telegram-preview.ts`.

- `me` — профиль и пользовательские данные.
- `vote`, `unvote` — голосование.
- `fav` — избранное.
- `community_stats` — статистика сообщества.
- `community_owner_status` — статус владельца.
- `click` — учёт переходов.
- `telegram_preview` — предварительный просмотр Telegram-канала, чата или публичного бота. Для бота проверяется username с окончанием `bot`.

## Публикации и редактирование профиля

Точка входа: `supabase/functions/api/handlers/community-submissions.ts`; действия разделены по сценариям:

- `community-submission-create.ts`: `submit` — новая публикация сообщества и проверка подключения Telegram-бота.
- `community-submission-edits.ts`: `submit_edit`, `community_edit_detail`, `my_edits` — отправка и чтение редакций профиля.
- `community-submissions-context.ts`: общий тип контекста обработчиков.

## Модерация и жалобы

Точка входа: `supabase/functions/api/handlers/moderation.ts`; она делегирует действия доменным модулям.

- `moderation-queue.ts`: `queue` — общая очередь заявок, редакций и жалоб; `stats` — статистика панели.
- `community-reports.ts`: `report_submit`, `report_resolve` — подача и рассмотрение жалоб.
- `moderation-submissions.ts` — точка входа для решений по заявкам; `moderation-edit.ts` обрабатывает `moderate_edit`, `moderation-application.ts` — `moderate`.
- `moderation-context.ts` — общий тип контекста обработчиков.

## Рекламные размещения

Публичные действия: `supabase/functions/api/handlers/promotions-public.ts`.

Административные обработчики: `supabase/functions/api/handlers/promotions-admin.ts`.

- `promotion_admin_list`
- `promotion_admin_create`
- `promotion_admin_update`
- `promotion_remove`

## Подписки на категории и предложения\n\n- `category-subscriptions.ts`: `category_subscriptions_get`, `category_subscriptions_save` — чтение и сохранение категорий, на которые пользователь подписан для каналов/чатов и ботов.\n- `improvement-suggestions.ts`: `suggestion_create` — сохранить предложение пользователя и уведомить администраторов.\n\n## Уведомления

Обработчики: `supabase/functions/api/handlers/notifications.ts`.

- `notes_latest`
- `notes_read`
- `notes_delete_all`

## Техническая поддержка

Точка входа: `supabase/functions/api/handlers/support.ts`; она делегирует действия специализированным модулям:

- `support-user.ts`: `support_list`, `support_create`, `support_reply`, `support_mark_read`.
- `support-admin.ts`: `support_admin_list`, `support_admin_reply`, `support_admin_mark_read`, `support_admin_status`.
- `support-context.ts`: общий тип контекста обработчиков.

## Администрирование сообществ

Точка входа: `supabase/functions/api/handlers/community-admin.ts`; она делегирует операции специализированным модулям:

- `community-admin-profile.ts`: `admin_set_owner_verified`, `admin_community_insights`, `admin_edit_community`.
- `community-admin-status.ts`: `admin_freeze`, `admin_delete`, `admin_purge`, `admin_restore`.
- `community-admin-list.ts`: `admin_list`.
- `community-admin-context.ts`: общий тип контекста обработчиков.

## Администрирование и персонал

Управление ролями: `supabase/functions/api/handlers/staff.ts`.

- `staff_list`, `staff_search`, `staff_set_role`

## Подключённые Telegram-сообщества

Обработчики: `supabase/functions/api/handlers/connected-chats.ts`.

- `my_connected_communities` — проверка подключённых чатов и прав пользователя/бота.
- `publish_promo_post` — публикация промопоста в выбранном чате.

## Загрузка файлов

Обработчики: `supabase/functions/api/handlers/storage.ts`.

- `upload_url` — проверка параметров и подготовка загрузки в Supabase Storage.

Всего в API router 54 action cases; 31 файл находится в `api/handlers/`.\n\n> Карта описывает существующие действия и не является гарантией, что все сценарии покрыты автоматическими тестами. При дальнейшем рефакторинге обработчики следует переносить по этим доменам, сохраняя общий контракт API.
