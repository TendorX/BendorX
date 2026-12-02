# Обзор проекта Bendor-X

## Назначение

Bendor-X — Telegram Mini App и каталог Telegram-сообществ. Пользователи находят сообщества, открывают их в Telegram, голосуют, добавляют в избранное и отправляют собственные сообщества на публикацию. Владельцам доступны управление публикацией и продвижение. Для команды предусмотрены модерация, административная панель и техническая поддержка.

Бот: [@BendorX_bot](https://t.me/BendorX_bot)  
Публичное приложение: https://tendorx.github.io/BendorX/

## Компоненты системы

| Часть | Назначение | Расположение |
|---|---|---|
| Telegram Mini App | Пользовательский интерфейс | src/ |
| Клиентский API | Запросы с Telegram initData | src/services/useApiClient.js |
| Серверный API | Авторизация и бизнес-сценарии | supabase/functions/api/ |
| База данных | Постоянные данные и SQL-логика | Supabase PostgreSQL |
| Медиа | Хранение изображений | Supabase Storage |
| Telegram Bot API | Webhook, чаты и платежи Stars | supabase/functions/bot-webhook/ |
| Публикация | Сборка и GitHub Pages | .github/workflows/pages.yml |

## Основные сценарии

- Каталог, поиск и просмотр сообществ.
- Голосование, избранное и переходы в Telegram.
- Добавление сообщества и отправка на модерацию.
- Редактирование опубликованного профиля через проверку модератором.
- Случайный выбор сообщества («Удиви меня») с автоматическим открытием Telegram-ссылки.
- Профиль, уведомления и аналитика публикаций.
- Покупка рекламного размещения через Telegram Stars.
- Администрирование, модерация и техническая поддержка.

## Важные границы

Frontend не должен содержать service-role ключи или токены бота. Защищённые API-сценарии проверяют подпись Telegram initData на сервере. Скрытие кнопки в интерфейсе не заменяет серверную проверку полномочий. Успешная сборка не доказывает работоспособность production Telegram/Supabase интеграций.

## Точки входа

- React: src/main.jsx → src/App.jsx → src/app/App.jsx.
- API: supabase/functions/api/index.ts.
- Telegram webhook: supabase/functions/bot-webhook/index.ts.
- SQL-миграции: supabase/migrations/.
- Рабочий процесс: DEVELOPMENT.md и ../CONTRIBUTING.md.
