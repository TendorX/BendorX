# Backend: API и серверные обработчики

## API точка входа

Основной endpoint: supabase/functions/api/index.ts.

Общий поток: проверка HTTP-метода и JSON → криптографическая проверка Telegram initData → проверка подписки → создание Supabase client с серверным ключом из Secrets → маршрутизация action → ответ или контролируемая ошибка.

## Доменные обработчики

Все API handlers находятся в supabase/functions/api/handlers/.

| Домен | Файлы |
|---|---|
| Голоса, избранное, профиль, статистика | community-actions.ts |
| Административные действия с сообществами | community-admin.ts и community-admin-*.ts |
| Новые публикации | community-submissions.ts, community-submission-create.ts |
| Редактирование публикаций | community-submission-edits.ts |
| Модерация и жалобы | moderation.ts, moderation-*.ts, community-reports.ts |
| Реклама | promotions-public.ts, promotions-admin.ts |
| Уведомления | notifications.ts |
| Персонал и роли | staff.ts |
| Поддержка | support.ts и support-*.ts |
| Подключённые чаты | connected-chats.ts |
| Загрузка медиа | storage.ts |
| Превью Telegram | telegram-preview.ts |\n| Подписки на категории | category-subscriptions.ts |\n| Предложения по улучшению | improvement-suggestions.ts |

Подробные имена action описаны в API_ACTIONS.md. Всего в текущем router 54 action cases и 31 файл handler.

## Общие серверные модули

supabase/functions/_shared/ содержит:
- http.ts — HTTP-ответы и ApiError.
- validation.ts — очистка и проверка входных данных.
- telegram-auth.ts — проверка initData и обслуживание webhook-конфигурации.
- telegram-bot.ts — общие функции Telegram Bot API.
- telegram-media.ts — получение и кэширование Telegram-медиа.
- supabase-rest.ts — REST-доступ к Supabase для webhook-сценариев.

## Telegram webhook

Отдельная функция: supabase/functions/bot-webhook/. index.ts проверяет секрет webhook и маршрутизирует updates. chats.ts обрабатывает изменения статуса бота в чатах. payments.ts обрабатывает pre-checkout и successful_payment для Telegram Stars.

## Безопасность

Service-role ключ и bot token читаются только из Supabase Secrets. Telegram ID защищённого пользователя берётся из проверенного initData. Каждое новое action должно проверять полномочия на сервере. Ошибки не должны раскрывать секреты или внутренние детали. Изменение API-контракта требует проверки frontend caller, handler и тестов.
