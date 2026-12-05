# Техническая карта Bendor-X

> Рабочая карта модульной версии. Перед изменением кода сверяйте эту страницу с фактическим состоянием выбранной ветки. Production `main` и Supabase не изменяются автоматически от правок в этой ветке.

## 1. Система целиком

Bendor-X — Telegram Mini App для публикации, поиска и продвижения Telegram-каналов, чатов и ботов. Пользовательский frontend работает в Telegram WebView; защищённые операции проходят через Supabase Edge Functions; бизнес-правила и постоянное состояние находятся в PostgreSQL и Storage.

Основные части:

| Часть | Технология | Ответственность |
|---|---|---|
| Mini App | React 18, Vite | Экраны, состояние интерфейса, пользовательские действия |
| Клиентские сервисы | Supabase JS, Telegram WebApp | initData, API-запросы, открытие Telegram |
| Серверный API | Supabase Edge Functions / Deno | Авторизация, проверка доступа, бизнес-сценарии |
| База | Supabase PostgreSQL | Пользователи, сообщества, голоса, модерация, реклама, поддержка |
| Медиа | Supabase Storage | Аватары и изображения сообществ |
| Telegram Bot | Telegram Bot API + webhook | Подключённые чаты, уведомления, Telegram Stars |
| CI и публикация | GitHub Actions, GitHub Pages | Проверка сборки и публикация production frontend |

## 2. Запуск frontend

Путь запуска:

`index.html → src/main.jsx → src/App.jsx → src/app/App.jsx`

- `src/main.jsx` создаёт React root и подключает `src/styles.css`.
- `src/App.jsx` — совместимая точка импорта.
- `src/app/App.jsx` — корневой компонент композиции, около 187 строк. Здесь соединяются состояние, feature hooks, оболочка, экраны и модальные слои.
- `src/styles.css → src/styles/index.css` — точка подключения тематических CSS-файлов.

## 3. Frontend: карта модулей

В `src/features/` находятся 14 предметных областей и около 100 модульных файлов.

| Область | Что находится внутри |
|---|---|
| `app/` | Композиция приложения, runtime hooks, сборка props, экранный и модальный слои |
| `home/` | Главная, рекламная карусель, случайный выбор сообщества |
| `catalog/` | Каталог, категории, поиск, состояние каталога и загрузка данных |
| `rating/` | Рейтинг каналов/чатов и отдельный рейтинг ботов |
| `communities/` | Карточка, детали, добавление, редактирование, голос, избранное |
| `profile/` | Профиль, публикации, аналитика, подписки на категории |
| `suggestions/` | Форма предложений по улучшению и отправка |
| `notifications/` | Список уведомлений, прочтение и удаление |
| `moderation/` | Очередь, жалобы, решения, модальные формы |
| `admin/` | Административная панель и рабочие состояния |
| `promotions/` | Покупка и администрирование рекламных мест, промопосты, карусель |
| `support/` | Пользовательская и административная техподдержка |
| `navigation/` | Вкладки, переходы, back-навигация |
| `telegram/` | Клиентские Telegram-действия |

### 3.1 Композиция и состояние

- `useAppCoreState.js` объединяет основное состояние: навигацию, каталог/рейтинг, продвижение, аккаунт, детали сообщества, жалобы и публикации.
- `useAppWorkflowState.js` собирает временные состояния форм и рабочих процессов: добавление сообщества, промопосты, админ-панель, «Удиви меня», предложения и временный UI.
- `useAppSupportState.js` отвечает за состояние поддержки.
- `useAppRuntimeServices.js` подключает API и внешние сервисы.
- `useAppPostViewServices.js` подготавливает сервисы после загрузки данных.
- `useAppViewFeatures.js` формирует производные данные карточек, каталога и случайного выбора.
- `useAppFeatureActions.js` объединяет действия предметных областей.
- `useAppLifecycle.js` связывает загрузку и обновление данных с жизненным циклом и вкладками.

Не переносите бизнес-логику обратно в `src/app/App.jsx`. Новое состояние размещайте в hook своей предметной области, действия — рядом с ним.

### 3.2 Экранный слой

`AppScreenRenderer.jsx` выбирает экран по текущей вкладке. Основные экраны:

- `HomePage.jsx` — главная, карусель, случайный выбор, списки каналов/чатов и ботов.
- `CatalogPage.jsx` — категории и поиск; раздельные режимы каналов/чатов и ботов.
- `RatingPage.jsx` — рейтинг по голосам/переходам и раздельные типы публикаций.
- `AddCommunityPage.jsx` — добавление канала, чата или бота.
- `ProfilePage.jsx` — профиль и переходы к вложенным разделам.
- `CategorySubscriptionsPage.jsx` — подписки на категории каналов/чатов и ботов.
- `SuggestionsPage.jsx` — предложения по улучшению Bendor-X.
- `PublicationAnalyticsPage.jsx` — аналитика публикаций.
- `NotificationsPage.jsx`, `SupportPage.jsx`, `AdminPage.jsx` — уведомления, поддержка и администрирование.

### 3.3 Модальные окна и навигация

- `AppModalLayer.jsx` объединяет модальные слои предметных областей.
- `appModalProps.js` собирает контракт props для модальных окон.
- `appAdminProps.js` собирает props административной части.
- `AppHeader.jsx`, `AppMainContent.jsx`, `AppBottomNavigation.jsx` формируют оболочку.
- `useAppNavigation.js` и `useAppNavigationState.js` отвечают за переходы и системную кнопку «Назад».

При добавлении нового вложенного экрана проверяйте сразу четыре места: маршрут в `AppScreenRenderer`, вход в экран, back-навигацию и активное состояние нижней панели.

## 4. Клиентские сервисы и утилиты

- `src/services/supabase/client.js` — публичная конфигурация Supabase, Telegram WebApp и URL API. Секретов service role и токена бота здесь быть не должно.
- `src/services/useApiClient.js` — отправляет action и Telegram initData в Edge Function.
- `src/utils/telegram.js` — разбор ссылок, форматирование и общие Telegram-утилиты.
- `src/config/appConfig.js` — роли, статусы, категории жалоб и справочники интерфейса.
- `src/styles/` — тематические CSS-файлы; порядок импорта в `styles/index.css` влияет на каскад.

## 5. Серверный API

Точка входа: `supabase/functions/api/index.ts`.

Поток запроса:

1. Проверка HTTP-метода и структуры JSON.
2. Проверка подписи Telegram initData на сервере.
3. Проверка обязательного доступа/подписки и полномочий.
4. Создание серверного Supabase client с ключом из Secrets.
5. Маршрутизация по `action` в доменный handler.
6. Возврат данных либо контролируемой ошибки.

В текущем дереве: **54 API action**, **31 файл handler**.

### 5.1 Доменные handlers

| Домен | Файлы |
|---|---|
| Голоса, избранное, профиль, статистика | `community-actions.ts` |
| Создание публикаций | `community-submissions.ts`, `community-submission-create.ts`, `community-submissions-context.ts` |
| Редактирование публикаций | `community-submission-edits.ts` |
| Администрирование сообществ | `community-admin.ts`, `community-admin-profile.ts`, `community-admin-status.ts`, `community-admin-list.ts`, `community-admin-context.ts` |
| Модерация и жалобы | `moderation.ts`, `moderation-queue.ts`, `moderation-submissions.ts`, `moderation-edit.ts`, `moderation-application.ts`, `moderation-context.ts`, `community-reports.ts` |
| Продвижение | `promotions-public.ts`, `promotions-admin.ts`, `promotions-expiry.ts` |
| Уведомления | `notifications.ts` |
| Персонал | `staff.ts` |
| Поддержка | `support.ts`, `support-user.ts`, `support-admin.ts`, `support-context.ts` |
| Подключённые чаты и промопосты | `connected-chats.ts` |
| Медиа | `storage.ts` |
| Telegram preview | `telegram-preview.ts` |
| Подписки на категории | `category-subscriptions.ts` |
| Предложения по улучшению | `improvement-suggestions.ts` |

Полный перечень action и назначение каждого обработчика: [API_ACTIONS.md](API_ACTIONS.md).

### 5.2 Общие backend-модули

`supabase/functions/_shared/`:

- `http.ts` — HTTP-ответы и `ApiError`.
- `validation.ts` — очистка и проверка входных данных.
- `telegram-auth.ts` — Telegram initData и webhook helper.
- `telegram-bot.ts` — Telegram Bot API, форматирование и общие отправки.
- `telegram-media.ts` — получение/кэширование Telegram-фото.
- `supabase-rest.ts` — REST-доступ к Supabase из webhook-сценариев.

## 6. Telegram webhook и платежи

Точка входа: `supabase/functions/bot-webhook/index.ts`.

- `chats.ts` обрабатывает добавление/удаление бота и изменения статуса в чатах.
- `payments.ts` обрабатывает Telegram Stars: pre-checkout и successful_payment.
- Telegram preview выполняется через `api/handlers/telegram-preview.ts`; тип `bot` проверяется отдельно от каналов/чатов, включая публичный username с окончанием `bot`.
- Telegram ID защищённого пользователя берётся из проверенного initData.
- Токен бота и service-role key хранятся в Supabase Secrets.

## 7. База данных и Storage

SQL-файлы находятся в `supabase/migrations/`; в текущей ветке их **76**. Основные сущности включают:

- профили и роли пользователей;
- сообщества, категории, несколько категорий на публикацию и типы `channel/group/supergroup/bot`;
- голоса, избранное, переходы и статистику;
- очередь модерации, редакции профилей и жалобы;
- рекламные размещения, заказы и платёжные записи Telegram Stars;
- уведомления и техническую поддержку;
- подписки пользователей на категории;
- предложения по улучшению.

Основные RPC, встречающиеся в потоках приложения: `tx_me`, `tx_catalog`, `tx_categories`, `tx_leaderboard`, `tx_submit_multi_complete`, `tx_submit_community_edit_with_changes`, `tx_vote`, `tx_fav`, `tx_rate_limit_consume`, `tx_save_category_subscriptions` и promotion/payment RPC.

Storage используется для изображений сообществ. Загрузка проходит через серверную выдачу signed upload URL; прямой доступ клиента к service role запрещён.

**Критически важно:** миграционный каталог не полностью совпадает с production migration ledger. Отдельные production RPC/объекты присутствуют в live-схеме, но не имеют очевидного соответствующего файла в Git. Перед изменением БД сверяйте [DATABASE.md](DATABASE.md), [AUDIT_MIGRATIONS.md](AUDIT_MIGRATIONS.md) и реальную схему. Файл миграции в ветке не означает, что он применён к production.

## 8. Тесты и CI

Команды проекта:

- `npm run build` — production-сборка Vite.
- `npm test` — Node.js test runner (`node --test`).

В дереве 31 файл тестов. Они покрывают маршрутизацию API, изоляцию загрузчиков, восстановление access state, атомарные SQL-сценарии, модерацию, платежи, поддержку, Telegram и регрессионные проверки восстановленных frontend-функций.

Workflow `.github/workflows/refactor-check.yml` выполняет production build, unit tests, type-check Supabase Edge Functions, запуск локального Supabase, применение миграций на чистой базе и DB regression tests. Отдельно проверяется build output.

Зелёный build или unit tests не доказывают реальное поведение в Telegram WebView. После технических проверок нужны ручные сценарии на мобильном устройстве.

## 9. Текущая стабилизация модульной версии

В ветке `fix/refactor-stability` восстанавливаются отличия от актуальной функциональности `main`, обнаруженные при сравнении:

- навигационные индикаторы карусели и защита переходов от быстрых прерванных свайпов;
- отдельные списки каналов/чатов и ботов на главной и в каталоге;
- отдельный рейтинг ботов;
- добавление, предпросмотр и редактирование ботов;
- экран подписок на категории и его API/SQL;
- экран предложений по улучшению и его API/SQL;
- доступность кнопки жалобы при невалидном тексте категории «Другое» — проверка выполняется при отправке, а не блокирует кнопку заранее.

Эти изменения находятся в рабочей ветке. Они не означают автоматическое обновление production `main`, deployment или применение SQL к production.

## 10. Известные ограничения и риски

1. Ветка модульного переноса исторически отстаёт от `main`; PR переноса не следует сливать вслепую. После стабилизации потребуется отдельное согласование и сверка diff/merge base.
2. История production migrations расходится с файлами репозитория. В частности, часть rate-limit объектов ранее была отмечена аудитом как не полностью представленная в tracked migrations.
3. Live RPC `tx_admin_edit_community` в production на момент read-only проверки не принимал `bot` в списке допустимых типов. Для этого подготовлена условная миграция `20261205010000_allow_bot_type_in_admin_community_edits.sql`; она не применялась к production.
4. Автоматический CI не выполняет полноценный E2E в Telegram WebView и не проверяет реальные платежи.
5. Перед production изменениями необходимы: зелёный CI на актуальном commit, ручная проверка сценариев, сверка миграций и отдельное согласование.

## 11. Связанные документы

- [Обзор проекта](PROJECT_OVERVIEW.md)
- [Архитектура](ARCHITECTURE.md)
- [Frontend](FRONTEND.md)
- [Backend](BACKEND.md)
- [Карта API](API_ACTIONS.md)
- [База данных](DATABASE.md)
- [Telegram](TELEGRAM.md)
- [Порядок разработки](DEVELOPMENT.md)
- [Журнал аудита и стабилизации](AUDIT_PROGRESS.md)
