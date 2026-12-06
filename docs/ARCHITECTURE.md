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
│   └── App.jsx                 # Корневой компонент композиции экранов (187 строк)
├── components/
│   └── common/
│       ├── AppOverlays.jsx     # Загрузка, пустые состояния, доступ и Telegram gate
│       └── PageHeader.jsx     # Единый заголовок экранов
├── config/
│   └── appConfig.js            # Роли, статусы, категории жалоб и темы карточек
├── features/
│   ├── app/
│   │   ├── AppHeader.jsx
│   │   ├── AppModalLayer.jsx
│   │   ├── AppScreenRenderer.jsx
│   │   ├── appScreenProps.js
│   │   ├── appModalProps.js
│   │   ├── appAdminProps.js
│   │   ├── useAppRuntimeServices.js
│   │   ├── useAppPostViewServices.js
│   │   ├── useAppViewFeatures.js
│   │   └── useAppFeatureActions.js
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
    └── index.css               # Подключает 12 тематических таблиц стилей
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
│   │       ├── community-admin-context.ts
│   │       ├── community-admin-profile.ts
│   │       ├── community-admin-status.ts
│   │       ├── community-admin-list.ts
│   │       ├── connected-chats.ts
│   │       ├── community-submissions.ts
│   │       ├── community-submissions-context.ts
│   │       ├── community-submission-create.ts
│   │       ├── community-submission-edits.ts
│   │       ├── moderation.ts
│   │       ├── moderation-context.ts
│   │       ├── moderation-queue.ts
│   │       ├── community-reports.ts
│   │       ├── moderation-submissions.ts
│   │       ├── moderation-edit.ts
│   │       ├── moderation-application.ts
│   │       ├── notifications.ts
│   │       ├── promotions-admin.ts
│   │       ├── promotions-public.ts
│   │       ├── staff.ts
│   │       ├── storage.ts
│   │       ├── support.ts
│   │       ├── support-context.ts
│   │       ├── support-user.ts
│   │       ├── support-admin.ts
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

1. `src/app/App.jsx` сокращён до 187 строк: состояние, runtime-сервисы, feature-actions и сборка props вынесены в отдельные hooks и модули. Дальше важно сохранять в корневом компоненте только композицию экранов и оболочки, не возвращая туда бизнес-логику.
2. Стили уже разнесены по 12 тематическим файлам, подключённым в исходном порядке. Внутри них ещё нужно отдельно разбирать повторяющиеся селекторы и каскад.
3. API router уменьшен до 595 строк; обработчики разнесены по доменам, а модерация дополнительно разделена на очередь, жалобы и решения. Дальнейшее дробление обработчиков выполнять только при наличии пользы и с сохранением контрактов API.
4. В названиях старых SQL-миграций встречаются повторяющиеся числовые префиксы (006, 007, 008). Перед исправлением имён нужно сверить фактическую историю применённых миграций в Supabase.
5. В репозитории есть сохранённые статические/собранные файлы в `web/`, а также повторяющиеся HTML entry/redirect-файлы. Их назначение и внешние ссылки нужно подтвердить до удаления.
6. Добавлены unit-тесты маршрутизации API (`tests/api-action-routing.test.js`). CI выполняет production build, unit tests, type-check Supabase Edge Functions и проверку build output. Отдельного lint script в package.json пока нет. package-lock.json хранится в репозитории, а CI устанавливает зависимости через npm ci.

## Принцип рефакторинга

Рефакторинг выполняется небольшими логическими изменениями. После каждого этапа проверяются импорты, production build и сохранение поведения. Изменения не должны менять UI, тексты, права доступа, бизнес-правила или структуру базы данных без отдельной необходимости.


## Состояние модульной версии после восстановления функциональности

- Frontend: каталог, рейтинг, главная, добавление/редактирование сообществ, подписки на категории и предложения по улучшению разделены по предметным областям. Типы публикаций включают каналы, чаты и Telegram-ботов.
- Backend: 31 файл доменных обработчиков включает модерацию, публикации, поддержку, уведомления, рекламу, персонал, Telegram-превью, подписки на категории и предложения по улучшению.
- `src/app/App.jsx` теперь отвечает за композицию UI и занимает 187 строк. Сборка экранных, административных и модальных props вынесена в `appScreenProps.js`, `appAdminProps.js` и `appModalProps.js`; последовательность runtime hooks сохранена.
- Feature orchestration вынесена в `useAppFeatureActions.js`, сервисы навигации/API/Telegram разделены по этапам инициализации.
- `supabase/functions/api/index.ts` занимает около 641 строки и маршрутизирует 54 API-действия; `check_subscription` остаётся в точке входа, остальные сценарии делегируются доменным handlers.
- Подробная актуальная карта frontend, API, базы, Telegram и CI находится в [TECHNICAL_MAP.md](TECHNICAL_MAP.md).


## Каталог: серверное разделение типов и totals

Публичная загрузка каталога проходит через `useCatalogData`:
- `tx_catalog` принимает необязательный `p_kind` (`bot` / `community` / `null`) и фильтрует тип на стороне PostgreSQL до выдачи ограниченного списка;
- `tx_catalog_counts()` возвращает точные totals одобренных и не удалённых записей отдельно для ботов и сообществ, без зависимости от `p_limit`;
- состояние вкладки каталога хранится в `useCatalogState`, поэтому refresh/reload сохраняет выбранный тип; Home и глобальный поиск без фильтра типа получают оба типа.


## Модерация редакций: атомарная проверка категорий

`moderate_edit` проверяет proposed payload в API handler, а `tx_review_community_edit` повторно валидирует его внутри транзакции. RPC блокирует revision/community и активные category rows до применения. Поддерживаемые kind: `channel`, `group`, `supergroup`, `bot`; bot-категории распознаются по slug с префиксом `bot-`. Ошибка проверки отменяет всю транзакцию, оставляя revision в `pending`.
