# Архитектура Bendor-X

## Назначение проекта

Bendor-X — Telegram Mini App для поиска, публикации, продвижения и модерации Telegram-сообществ.

## Технологический стек

- React 18 + Vite — клиентское приложение.
- Supabase — база данных, Storage и Edge Functions.
- Telegram Web Apps SDK — запуск и авторизация через Telegram.
- Telegram Bot API — webhook, платежи Telegram Stars и подключение бота к чатам.
- GitHub Actions + GitHub Pages — сборка и публикация frontend.

## Структура frontend

```text
src/
├── app/
│   └── App.jsx                 # Корневой компонент и координация экранов
├── components/
│   └── common/
│       ├── AppOverlays.jsx     # Загрузка, пустые состояния, доступ и Telegram gate
│       └── PageHeader.jsx     # Единый заголовок экранов
├── config/
│   └── appConfig.js            # Роли, статусы, категории жалоб и темы карточек
├── features/
│   ├── catalog/
│   │   ├── CatalogPage.jsx
│   │   └── useCatalogData.js
│   ├── communities/
│   │   ├── AddCommunityPage.jsx
│   │   ├── components/
│   │   │   └── CommunityCard.jsx
│   │   └── hooks/
│   │       ├── useCommunityActions.js
│   │       └── useCommunityPresentation.js
│   ├── notifications/
│   │   └── NotificationsPage.jsx
│   ├── profile/
│   │   ├── ProfilePage.jsx
│   │   └── PublicationAnalyticsPage.jsx
│   ├── home/
│   │   └── HomePage.jsx
│   ├── rating/
│   │   └── RatingPage.jsx
│   ├── support/
│   │   ├── SupportPage.jsx
│   │   ├── useSupportState.js
│   │   └── useSupportActions.js
│   └── promotions/
│       └── components/
│           └── PromotionCarousel.jsx
├── services/
│   └── supabase/
│       └── client.js           # Клиент Supabase и Telegram WebApp
├── utils/
│   └── telegram.js             # Форматирование и разбор Telegram-ссылок
├── App.jsx                     # Совместимый re-export корневого компонента
├── main.jsx                    # Точка входа React
├── styles.css                  # Совместимая точка подключения стилей
└── styles/
    └── index.css               # Основная таблица стилей (будет делиться по доменам)
```

### Правила размещения кода

- Повторно используемые визуальные элементы размещаются в `components/`.
- Элементы, принадлежащие одной предметной области, размещаются в `features/<domain>/`.
- Доступ к Supabase, Telegram и другим внешним системам — в `services/`.
- Чистые функции без React и сетевых побочных эффектов — в `utils/`.
- Константы интерфейса и бизнес-справочники — в `config/`.
- `app/App.jsx` координирует приложение; новые крупные сценарии не следует добавлять туда целиком.

## Структура Supabase

```text
supabase/
├── functions/
│   ├── _shared/
│   │   ├── http.ts             # HTTP-ответы и ApiError
│   │   ├── validation.ts       # Очистка и проверка входных данных
│   │   ├── telegram-auth.ts    # Проверка Telegram initData и настройка webhook
│   │   └── telegram-media.ts   # Кэширование Telegram-фото в Storage
│   ├── api/
│   │   ├── index.ts            # Проверка запроса, Telegram auth и маршрутизация
│   │   └── handlers/
│   │       ├── community-actions.ts
│   │       ├── community-admin.ts
│   │       ├── connected-chats.ts
│   │       ├── community-submissions.ts
│   │       ├── connected-chats.ts
│   │       ├── moderation.ts
│   │       ├── notifications.ts
│   │       ├── promotions-admin.ts
│   │       ├── promotions-public.ts
│   │       ├── promotions-public.ts
│   │       ├── staff.ts
│   │       ├── storage.ts
│   │       ├── storage.ts
│   │       ├── support.ts
│   │       └── telegram-preview.ts
│   └── bot-webhook/
│       ├── index.ts            # Проверка webhook и маршрутизация
│       ├── chats.ts            # Подключение и отключение чатов
│       └── payments.ts         # Платежи Telegram Stars
└── migrations/                 # История изменений схемы PostgreSQL
```

### Правила backend

- Все новые общие проверки и HTTP-примитивы должны переиспользовать `functions/_shared/`.
- Токены бота и service role key должны оставаться в Secrets Supabase.
- Клиентские запросы к защищённым операциям должны проходить серверную проверку Telegram initData.
- Новые API-действия должны иметь понятное имя, проверку полномочий и обработку ошибок.
- Миграции после применения в рабочей базе нельзя переименовывать или переписывать без проверки истории `supabase_migrations.schema_migrations`.

## Публикация

GitHub Actions workflow `.github/workflows/pages.yml` собирает Vite-приложение и публикует только каталог `dist/` в GitHub Pages. Ветка `refactor/project-structure` предназначена для проверки реорганизации и не публикуется production workflow.

## Технический долг, который ещё требует отдельной работы

1. Корневой компонент приложения остаётся крупным orchestrator-компонентом. Его состояния и обработчики нужно постепенно распределить по предметным hooks и экранам.
2. Стили уже разнесены по 12 тематическим файлам, подключённым в исходном порядке. Внутри них ещё нужно отдельно разбирать повторяющиеся селекторы и каскад.
3. API router уменьшен и часть действий вынесена в `api/handlers/`. В нём ещё остаются публичные сценарии каталога, профиля и другие действия, которые предстоит выделить.
4. В названиях старых SQL-миграций встречаются повторяющиеся числовые префиксы (006, 007, 008). Перед исправлением имён нужно сверить фактическую историю применённых миграций в Supabase.
5. В репозитории есть сохранённые статические/собранные файлы в `web/`, а также повторяющиеся HTML entry/redirect-файлы. Их назначение и внешние ссылки нужно подтвердить до удаления.
6. На исходном состоянии отсутствовали автоматические unit/integration tests, lint script и lock-файл npm. Production workflow выполняет сборку, но не полноценный набор тестов.

## Принцип рефакторинга

Рефакторинг выполняется небольшими логическими изменениями. После каждого этапа проверяются импорты, production build и сохранение поведения. Изменения не должны менять UI, тексты, права доступа, бизнес-правила или структуру базы данных без отдельной необходимости.


## Состояние после второго этапа

- Frontend: загрузка каталога/рейтинга, действия с сообществами и подготовка карточек вынесены в отдельные hooks.
- Backend: обработчики модерации, публикаций, поддержки, уведомлений, административной рекламы, управления персоналом, административных действий над сообществами и Telegram-превью находятся в `api/handlers/`.
- `src/app/App.jsx` и `supabase/functions/api/index.ts` всё ещё содержат значительный объём координационной и прикладной логики. Их дальнейшее дробление — следующий этап, а не завершённая задача.
