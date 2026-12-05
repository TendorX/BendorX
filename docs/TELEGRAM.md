# Telegram: Mini App, бот и платежи

## Mini App и авторизация

Telegram WebApp объект читается в src/services/supabase/client.js. Клиент передаёт initData в API через src/services/useApiClient.js.

Серверная проверка находится в supabase/functions/_shared/telegram-auth.ts: проверяется HMAC-подпись, срок auth_date и структура user. Не считайте initDataUnsafe доверенным серверным источником Telegram ID.

## Переходы в Telegram

- Общие функции ссылок: src/utils/telegram.js.
- Действия Telegram из интерфейса: src/features/telegram/useTelegramActions.js.
- Рулетка «Удиви меня»: src/features/home/useSurpriseDiscovery.js.

Рулетка выбирает сообщество и после завершения анимации автоматически открывает Telegram-ссылку. При изменениях сохраняйте автоматическое открытие и проверяйте сценарий внутри Telegram WebApp, а не только в обычном браузере.

## Бот и webhook

Endpoint: supabase/functions/bot-webhook/index.ts. Он проверяет заголовок x-telegram-bot-api-secret-token, обрабатывает my_chat_member через chats.ts, платежные updates через payments.ts, а команду /start в личном чате использует для отправки кнопки открытия Mini App.

Настройка webhook helper находится в supabase/functions/_shared/telegram-auth.ts. При первом обращении в тёплом экземпляре helper повторно применяет полный набор параметров через `setWebhook`, включая детерминированный `secret_token` и `allowed_updates`; `drop_pending_updates` всегда `false`. Это сделано потому, что `getWebhookInfo` не возвращает `secret_token`, поэтому по одному URL и списку обновлений нельзя подтвердить, что заголовок будет совпадать с проверкой endpoint. Повторная установка не должна удалять ожидающие updates.

## Публичные Telegram-ссылки и боты\n\nПредпросмотр через `telegram_preview` поддерживает публичные каналы, чаты и ботов. Для бота проверяется username, заканчивающийся на `bot`; тип передаётся дальше в атомарную SQL-операцию публикации. Подключённые чаты и боты, которые добавляются в группы, остаются отдельным сценарием и проверяются через `my_connected_communities`.\n\n## Telegram Stars

Платёжная логика находится в supabase/functions/bot-webhook/payments.ts и API promotion handlers. Перед подтверждением pre-checkout сверяются payload, пользователь, валюта XTR, сумма, срок заказа, слот и доступность сообщества. После successful_payment заказ активируется с проверкой соответствия платежа.

Полная техническая карта: [TECHNICAL_MAP.md](TECHNICAL_MAP.md).\n\nДля проверки платежей нужны реальные тестовые Telegram updates и тестовая среда Supabase. Type-check не подтверждает прохождение реального платежа.
