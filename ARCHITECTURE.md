# Bendor-X — карта архитектуры проекта

> Документ описывает фактическую структуру ветки `main` на момент проверки: **commit `5c722283925c7cd0b25efad5d8f48047ab35f352`** (`Fix line breaks in category Telegram alerts`, 2026-12-04 19:36 UTC).
>
> Это рабочая карта зависимостей для сопровождения и безопасных изменений. Она не означает, что все сценарии уже прошли ручное тестирование внутри Telegram.

## 1. Что представляет собой проект

Bendor-X — Telegram Mini App для поиска и продвижения Telegram-каналов, чатов и ботов.

Основные части системы:

1. **Frontend:** React 18 + Vite, исходный код в `src/`.
2. **Публичный хостинг:** GitHub Pages. Production-сборка создаётся GitHub Actions из ветки `main`.
3. **Backend:** Supabase Edge Functions:
   - `supabase/functions/api/index.ts` — основной API приложения;
   - `supabase/functions/bot-webhook/index.ts` — webhook Telegram-бота.
4. **База данных:** Supabase Postgres, SQL-функции/RPC и миграции в `supabase/migrations/`.
5. **Файлы сообществ:** Supabase Storage, bucket `community-media`.
6. **Telegram:** Mini App API, проверка initData и подписки, ссылки на сообщества, Telegram Stars, webhook бота.

Публичные адреса:
- Mini App: https://tendorx.github.io/BendorX/
- Бот: https://t.me/BendorX_bot

## 2. Запуск и публикация

### Frontend

Цепочка запуска:

`index.html` → Telegram Web App SDK → `public/config.js` → `src/main.jsx` → `src/App.jsx`.

- `src/main.jsx` создаёт React root, подключает `App.jsx` и глобальный `styles.css`.
- `index.html` подключает Telegram Web App SDK и публичный `config.js`.
- `public/config.js` задаёт `window.CFG`: Supabase URL и публичный publishable/anon key. Секретного service-role key в клиентском конфиге быть не должно.
- `vite.config.js` задаёт base path `/BendorX/` и папку сборки `dist/`.

### CI/CD

Файл `.github/workflows/pages.yml`:
1. запускается при push в `main` или вручную;
2. использует Node.js 22;
3. выполняет `npm install` и `npm run build`;
4. проверяет `dist/index.html`, `dist/config.js` и путь assets;
5. публикует `dist/` в GitHub Pages.

В `package.json` сейчас есть только scripts `dev` и `build`; отдельного тестового или lint-скрипта нет.

`.github/workflows/gpt-preview.yml` относится к отдельной preview-ветке `GPT-version-2-auto-card-background`, не к production-деплою `main`.

В репозитории также есть `web/` с собранными JS/CSS-артефактами. Текущий production workflow собирает сайт из Vite в `dist/`, а не публикует `web/`. Поэтому при изменениях исходников ориентируемся на `src/`, а не редактируем minified-файлы в `web/assets/` как первоисточник.

## 3. Frontend: где что находится

### Центральный координатор

`src/App.jsx` — главный координатор приложения (около 1 500 строк на проверенном commit). Здесь пока сосредоточены:
- большая часть React state и refs;
- Telegram-контекст, initData и роли;
- Supabase client и общий API helper;
- загрузка публичного каталога, профиля, уведомлений, рейтинга и админских данных;
- переходы между вкладками и обработка кнопки «Назад» Telegram;
- сборка props для страниц и модальных окон;
- создание action-фабрик и связывание их с компонентами;
- сценарий «Удиви меня» и рулетка;
- загрузка изображений и отправка заявок.

**Важно:** вынесенные компоненты не являются независимыми страницами с собственным backend. Большинство получают данные, setters и callbacks из `App.jsx`. При переносе обработчика нужно проследить весь путь: state → action/helper → props → компонент → API → SQL/таблица → обновление state.

### Точка входа, константы и hooks

| Путь | Ответственность |
|---|---|
| `src/main.jsx` | React root и подключение глобальных стилей |
| `src/constants/app.js` | роли сотрудников, категории жалоб, статусы, темы карточек |
| `src/hooks/useHomeData.js` | производные списки главной: сортировка, промо-слайды, доступные для рулетки сообщества, избранное и голоса |
| `src/hooks/useStaffActions.js` | загрузка списка сотрудников, поиск и изменение роли |
| `src/styles.css` | глобальные стили всех страниц, карточек, модалок, адаптивности и анимаций |

### Компоненты страниц

| Файл | Назначение |
|---|---|
| `src/components/HomePage.jsx` | главная, рекламная карусель, рулетка, список каналов/чатов и ботов |
| `src/components/CatalogPage.jsx` | каталог, фильтр категорий, поиск, переключение боты/сообщества |
| `src/components/CategorySubscriptionsPage.jsx` | подписки пользователя на уведомления по категориям |
| `src/components/AddCommunityPage.jsx` | форма добавления, выбор подключённого Telegram-чата, загрузка превью |
| `src/components/RatingPage.jsx` | рейтинг и переключатели типа/метрики/периода |
| `src/components/ProfilePage.jsx` | профиль и переходы в пользовательские разделы |
| `src/components/MyPublicationsPage.jsx` | публикации пользователя |
| `src/components/MyVotesPage.jsx` | сообщества, за которые пользователь голосовал |
| `src/components/MyFavoritesPage.jsx` | избранное |
| `src/components/PublicationAnalyticsPage.jsx` | статистика публикации и действия с ней |
| `src/components/NotificationsPage.jsx` | уведомления |
| `src/components/SupportPage.jsx` | пользовательская поддержка |
| `src/components/SuggestionsPage.jsx` | отправка предложений по улучшению |

### Карточки, модальные окна и общие элементы

| Файл | Назначение |
|---|---|
| `CommunityCard.jsx` | карточка сообщества: фото, описание, категории, голосование и открытие |
| `PromotionCarousel.jsx` | карусель рекламных слайдов, autoplay, drag/swipe, точки и циклический переход |
| `CommunityDetailModal.jsx` | подробная карточка сообщества и действия пользователя/администратора |
| `CommunityReportModal.jsx` | жалоба или обращение владельца по поводу публикации |
| `EditCommunityModal.jsx` | редактирование профиля сообщества |
| `ModerationQueue.jsx` | список заявок на модерацию |
| `QueueDetailModal.jsx` | подробности заявки/жалобы и действия модератора |
| `ModerationActionModals.jsx` | подтверждение действий по жалобе и сообществу |
| `RejectModal.jsx` | причина отклонения |
| `AdminCommunities.jsx` | админский список сообществ, поиск, вкладки и действия |
| `AdminMetrics.jsx` | метрики админ-панели |
| `StaffManagement.jsx` | управление сотрудниками |
| `SupportAdminModal.jsx` | административная работа с обращениями |
| `AppStates.jsx` | BootLoader, EmptyState, Metric, SubscriptionGate, TelegramGate |
| `PromoPostWizard.jsx` | мастер рекламного поста в подключённую группу |
| `PromotionPurchaseModal.jsx` | покупка продвижения |
| `PromotionSlots.jsx` | список рекламных слотов |
| `PromotionComposer.jsx` | создание административного размещения |
| `PromotionDetail.jsx` | подробности и изменение административного размещения |
| `PromotionConfirmDialog.jsx` | подтверждение административного действия с рекламой |

## 4. Frontend utils: логика, вынесенная из App

Фабрики принимают зависимости аргументами (API, state, setters, callbacks) и возвращают обработчики. Они связаны с `App.jsx` и компонентами через передаваемые props.

| Файл | Ответственность |
|---|---|
| `src/utils/telegram.js` | нормализация Telegram-ссылок, проверка назначения и извлечение username |
| `src/utils/telegramNavigationActions.js` | открытие Telegram-ссылок, сообществ и профилей |
| `src/utils/categories.js` | подписи категорий и склонение слова «категория» |
| `src/utils/format.js` | форматирование чисел |
| `src/utils/communityInteractionActions.js` | голосование, отмена голоса, избранное, открытие карточки |
| `src/utils/connectedCommunityActions.js` | список подключённых чатов, выбор закрытой группы, получение Telegram-превью |
| `src/utils/publicationActions.js` | открытие статистики, загрузка данных редактирования и загрузка аватара |
| `src/utils/communityModerationActions.js` | отправка жалоб, разбор жалоб, одобрение/отклонение правок |
| `src/utils/moderationFlowActions.js` | общая модерация, проверка владельца, сценарий обращения владельца в поддержку |
| `src/utils/communityAdminModerationActions.js` | заморозка, восстановление, архивирование и окончательное удаление сообщества |
| `src/utils/adminCommunityActions.js` | просмотр истории сообщества, подтверждение владельца, админское редактирование |
| `src/utils/promotionAdminActions.js` | создание/изменение/удаление административной рекламы |
| `src/utils/promoPostActions.js` | выбор подключённого чата и публикация рекламного поста |
| `src/utils/supportActions.js` | создание обращения и ответы пользователя/администратора |
| `src/utils/supportTicketActions.js` | открытие обращений, отметка прочтения и изменение статуса |
| `src/utils/support.js` | подписи статусов и категорий поддержки |

**Правило:** если меняется аргумент фабрики или возвращаемый ею handler, одновременно проверяются:
1. место вызова фабрики в `App.jsx`;
2. объект зависимостей, переданный в фабрику;
3. место, где handler передаётся компоненту;
4. props и фактическое использование handler в компоненте;
5. backend action и формат payload;
6. обновление локального state после ответа.

## 5. Как frontend обращается к Supabase

В `App.jsx` есть общий helper `api(action, payload)`. Он отправляет POST на:

`{CFG.url}/functions/v1/api`

В запрос передаются публичный ключ Supabase, `initData` Telegram и `action` с payload. Ответ возвращается как `result.data`.

Есть два пути работы с данными:

### Публичные чтения через Postgres RPC

- `tx_categories` — список категорий;
- `tx_catalog` — каталог с поиском, категорией, сортировкой и ограничением;
- `tx_media` — пути изображений;
- `tx_leaderboard` — рейтинг с параметрами метрики, периода и типа публикации.

Основная загрузка каталога выполняется в `loadPublic`: три RPC-запроса идут параллельно. Есть request-id защита, чтобы старый ответ не перезаписал более новый выбор фильтра.

### Защищённые действия через Edge Function `api`

Edge Function:
- проверяет подпись Telegram initData и срок её действия;
- определяет Telegram user ID только из проверенных данных;
- проверяет членство пользователя в канале `@BendorX` для защищённых действий;
- создаёт Supabase client с service-role key на сервере;
- маршрутизирует запрос по `body.action`;
- возвращает JSON `{ ok, data }` либо ошибку.

Service-role key и Telegram bot token должны оставаться только в Supabase Secrets. Не переносить их в `public/config.js`, frontend или репозиторные файлы.

## 6. Backend API: карта действий

Основной backend-файл: `supabase/functions/api/index.ts` (около 3 450 строк, один большой action switch). В нём обнаружено 54 action-ветки.

| Домен | Actions |
|---|---|
| Доступ и публичные данные | `check_subscription`, `community_website`, `active_promotions`, `promotion_invoice`, `telegram_preview`, `click` |
| Подключённые Telegram-чаты и посты | `my_connected_communities`, `publish_promo_post` |
| Подписки на категории | `category_subscriptions_get`, `category_subscriptions_save` |
| Профиль и взаимодействия | `me`, `vote`, `unvote`, `fav`, `community_stats`, `community_owner_status` |
| Добавление и редактирование | `submit`, `submit_edit`, `community_edit_detail`, `my_edits`, `upload_url` |
| Модерация | `queue`, `report_submit`, `report_resolve`, `moderate_edit`, `moderate` |
| Статистика | `stats` |
| Административная реклама | `promotion_admin_list`, `promotion_admin_create`, `promotion_admin_update`, `promotion_remove` |
| Уведомления | `notes_latest`, `notes_read`, `notes_delete_all` |
| Поддержка | `support_list`, `support_create`, `support_reply`, `support_admin_list`, `support_admin_reply`, `support_mark_read`, `support_admin_mark_read`, `support_admin_status` |
| Предложения | `suggestion_create` |
| Управление сообществами | `admin_set_owner_verified`, `admin_community_insights`, `admin_edit_community`, `admin_freeze`, `admin_delete`, `admin_purge`, `admin_restore`, `admin_list` |
| Сотрудники | `staff_list`, `staff_search`, `staff_set_role` |

При изменении action нужно искать все вызовы в `App.jsx`, `src/utils/` и компонентах. Нельзя менять имя action, ключи payload или форму результата только на одной стороне.

## 7. Telegram webhook и оплата Stars

`supabase/functions/bot-webhook/index.ts` — отдельный серверный вход для Telegram Bot API.

Обрабатывает:
- `/start` в личном чате и выдачу кнопки открытия Mini App;
- `pre_checkout_query` — проверку ожидающего заказа, владельца сообщества, суммы, валюты XTR и слота;
- `successful_payment` — повторную проверку платежа и активацию размещения;
- `my_chat_member` — запись подключения/изменения статуса бота в группе или канале.

Связанный сценарий покупки:
1. Frontend вызывает `promotion_invoice`.
2. Backend создаёт ожидающий заказ и формирует Telegram invoice.
3. Telegram вызывает webhook для pre-checkout.
4. После успешной оплаты webhook активирует запись `promotions`.
5. Frontend повторно запрашивает `active_promotions` и обновляет главную.
6. Слоты размещений распределяются триггером БД.

Это сквозной сценарий: frontend + API + webhook + таблица promotions + SQL trigger. Изменять его нужно только целиком, с проверкой всех звеньев.

## 8. Основные таблицы и хранилища

По обращениям основного API и миграциям используются следующие таблицы/объекты данных:

- `profiles` — профиль Telegram-пользователя, роль и пользовательские данные;
- `categories` — категории каталога;
- `communities` — публикации, владельцы, тип, категории, карточка и статус;
- `votes` и `favorites` — голоса и избранное;
- `notifications` — уведомления;
- `audit_log` — административный журнал;
- `community_click_events` — переходы/посещения;
- `community_edit_revisions` — предложенные версии профилей и их модерация;
- `community_reports` — жалобы;
- `promotions` — рекламные заказы и активные размещения;
- `bot_connected_chats` — группы/каналы, где бот добавлен;
- `support_tickets` и `support_messages` — обращения и переписка;
- `improvement_suggestions` — предложения по улучшению;
- `category_subscriptions` — подписки на категории;
- `category_notification_deliveries` — защита от повторной отправки уведомлений по новой публикации.

Storage bucket: `community-media`. Frontend получает подписанный upload URL через `upload_url`, затем отправляет файл в Storage через `uploadToSignedUrl`. В базе хранится путь к объекту, а не само изображение.

## 9. Миграции базы данных

Все SQL-изменения находятся в `supabase/migrations/`. Это история изменений схемы, функций, политик, индексов и триггеров. Frontend и Edge Functions зависят от итоговой версии этих объектов.

Основные этапы истории:

- `001–005`: базовые профили, категории, сообщества, голоса, избранное, уведомления, модерация, публичный каталог, сортировка, клики и рейтинг.
- `006–011`: несколько категорий на сообщество, пользовательские карточки и рамки, аналитика, снятие старого лимита заявок, удаление тестовых записей.
- `20261129*`: адаптивный поиск; редактирование опубликованного профиля через очередь модерации; проверка категорий и безопасность одобрения правок; заморозка/архивирование по жалобам; профильные фото.
- `20261130*`: учёт подключённых Telegram-чатов; архив/восстановление/окончательное удаление сообществ; ограничения административных RPC; центр поддержки и отметки прочтения; настраиваемая длительность рекламы, временное замещение и пять рекламных слотов.
- `20261201*`: внешние ссылки сайтов в профиле сообщества и сохранение website URL при legacy-редактировании.
- `20261204*`: Telegram-боты как отдельный тип публикаций, валидация username бота, категории ботов, отдельный рейтинг ботов, исключение главного администратора из rate limit, предложения пользователей и подписки на категории.

**Важная особенность истории:** в ранних именах есть повторяющиеся числовые префиксы `006`, `007` и `008`. Перед любыми действиями Supabase CLI с историей миграций нужно сверить реальные версии в базе и локальные имена. Не переименовывать и не переигрывать старые миграции наугад. Для уже работающей production-базы новые изменения оформлять отдельными forward-миграциями после проверки состояния БД.

## 10. Сквозные цепочки ключевых функций

### Главная, каталог и поиск
`HomePage/CatalogPage` → props из `App.jsx` → `loadPublic` → `tx_categories + tx_catalog + tx_media` → Postgres → React state → карточки.

Поиск и фильтрация зависят от SQL-логики `tx_catalog`, а не только от React-компонента. Если меняется поведение поиска, проверять frontend payload, сигнатуру RPC и миграции `tx_catalog`.

### Голосование и избранное
`CommunityCard` → callback из `communityCardProps` → `changeVote/changeFavorite` в `communityInteractionActions` → API `vote/unvote/fav` → backend/DB → обновление `me` и/или `reloadEverything` → новые карточки и счётчики.

### Добавление сообщества
`AddCommunityPage` → state формы в `App.jsx` → Telegram preview/подключённые чаты → обработка изображения → `upload_url` + Storage → API `submit` → SQL-проверки и создание публикации → профиль/очередь модерации. Для закрытых групп и ботов есть отдельные ветви валидации.

### Редактирование опубликованного сообщества
`MyPublicationsPage/PublicationAnalyticsPage` → `openEditPublication` → `community_edit_detail` → `EditCommunityModal` → `submitCommunityEdit` → `submit_edit` → `community_edit_revisions` → `ModerationQueue/QueueDetailModal` → `moderate_edit` → обновление опубликованного профиля только после одобрения.

Админское редактирование идёт отдельным действием `admin_edit_community` и не должно случайно попадать в обычный пользовательский сценарий модерации.

### Жалобы и админские действия
`CommunityDetailModal` → `openCommunityReport` → проверка `community_owner_status` → `CommunityReportModal` → `report_submit` → очередь → `report_resolve`. Заморозка, архивирование, восстановление и purge идут через отдельные admin actions и SQL-функции.

### Продвижение
`PromotionCarousel/PromotionPurchaseModal` → `promotion_invoice` → Telegram Stars → `bot-webhook` → `promotions` → триггер распределения слотов → `active_promotions` → `useHomeData` → `PromotionCarousel`.

Админское создание/продление/удаление размещений использует отдельные `promotion_admin_*` actions и `promotion_remove`.

### Поддержка
`SupportPage` и `SupportAdminModal` → `supportActions/supportTicketActions` → support API actions → `support_tickets/support_messages` → обновление списков, unread-флагов и статусов.

### Подключённые чаты и рекламный пост
Telegram `my_chat_member` → webhook → `bot_connected_chats` → `my_connected_communities` → выбор чата в форме или `PromoPostWizard` → `publish_promo_post` → Telegram Bot API.

### Подписки на категории
`CategorySubscriptionsPage` → `category_subscriptions_get/save` → таблица подписок. При одобрении новой публикации API находит подписчиков и фиксирует отправки в `category_notification_deliveries`, чтобы не рассылать повторно.

## 11. Самые важные точки связанности и риски при переносе

1. **`App.jsx` — центральный граф зависимостей.** Большинство страниц и модалок получают props оттуда. При извлечении нельзя забыть setter, callback, ref или derived value.
2. **Action-фабрики зависят от формы аргументов.** Пропущенный аргумент может дать ошибку только при нажатии конкретной кнопки, а не во время сборки.
3. **Имена API actions — контракт frontend/backend.** Проверять обе стороны и payload/result.
4. **RPC — контракт frontend/SQL.** Проверять вызовы `supabase.rpc`, сигнатуру функции и последнюю миграцию, которая её меняет.
5. **Карточка используется в нескольких разделах.** Изменение `CommunityCard` может повлиять на главную, каталог, избранное, голоса и промо-карусель.
6. **Рекламный сценарий распределён по нескольким системам.** Frontend, API, webhook, SQL trigger и Telegram Stars должны оставаться согласованными.
7. **CSS — общая поверхность.** Компоненты используют глобальные классы из одного большого `styles.css`; перенос JSX без переноса/проверки классов ломает внешний вид, даже если React build проходит.
8. **Миграции — не обычные повторно запускаемые скрипты.** Production schema могла уже применить их. Перед SQL-изменениями сверять историю и текущие определения функций/таблиц.
9. **Webhook и API используют один набор секретов и Telegram-бота.** Не менять имена секретов, webhook URL или secret-token алгоритм изолированно.
10. **Build не равен проверке поведения.** Сборка ловит синтаксис и часть import/export ошибок, но не ловит отсутствующий prop, неверную роль, неработающий callback, SQL-несовместимость или ошибки Telegram runtime.

## 12. Обязательный порядок безопасного изменения кода

Перед каждым изменением:

1. Зафиксировать конкретный сценарий пользователя, который меняем.
2. Найти точку входа в UI и все места использования затрагиваемого компонента/helper.
3. Проследить данные и callbacks по цепочке до API, SQL/RPC, Storage или Telegram.
4. Найти все обратные зависимости: кто импортирует файл, кто вызывает action, кто читает изменяемые поля.
5. Проверить связанные миграции и актуальную сигнатуру backend action/RPC.
6. Сформулировать минимальный набор файлов, которые действительно нужно изменить.
7. Вносить изменение небольшим коммитом; не объединять несвязанные улучшения.

После изменения:

1. Проверить diff и импорты/экспорты.
2. Проверить соответствие props и аргументов фабрик.
3. Проверить frontend action ↔ backend action ↔ SQL/RPC contract.
4. Выполнить `npm run build`.
5. Проверить GitHub Actions build/deploy.
6. Для затронутого сценария отдельно выполнить ручную проверку внутри Telegram Mini App. Если runtime-проверка не выполнена, прямо так и отметить — успешная сборка не доказывает, что функция работает.
7. Обновить этот документ, если поменялись связи, структура или контракт.

## 13. Ограничения текущей карты

- Карта построена по исходникам и миграциям ветки `main` на указанном commit.
- Реальное состояние production database, применённые migration versions, Supabase Secrets и настройки Telegram BotFather не выводятся из Git-репозитория и не считаются проверенными этим документом.
- Наличие SQL-функции в миграции не доказывает, что именно эта версия сейчас установлена в production.
- Для изменения backend/SQL необходимо дополнительно сверять текущую схему и функции в подключённом Supabase-проекте.
- Ручной end-to-end прогон всех функций внутри Telegram в рамках создания этой карты не выполнялся.

---

**Главное правило сопровождения Bendor-X:** не переносить и не менять изолированный «кусок». Сначала проследить всю цепочку его зависимостей и контрактов, затем менять минимальный связанный набор файлов и проверять сценарий целиком.


## 14. Проверенная инвентаризация текущего main

Повторная сверка выполнена после добавления этой карты. Ветка `main` указывает на commit `417e924c0b30d044156340d8dfd247a3ac319bae`. Рекурсивное дерево GitHub вернуло 129 файловых объектов; структура исходников ниже относится именно к этому состоянию репозитория.

### Фактическая роль App.jsx

На проверенном состоянии `src/App.jsx` содержит 1 487 строк. Это не просто точка маршрутизации: файл импортирует практически все экраны и модальные окна, все основные action-фабрики, оба пользовательских hook и константы приложения. Значит, изменение props, состояния или callbacks в нём может затронуть сразу несколько доменов.

Прямые RPC-вызовы из App:
- `tx_categories`
- `tx_catalog`
- `tx_media`
- `tx_leaderboard`

Прямые вызовы API из App включают:
- `notes_read`, `notes_latest`, `notes_delete_all`
- `active_promotions`, `promotion_remove`, `promotion_invoice`, `promotion_admin_list`
- `telegram_preview`, `upload_url`, `check_subscription`
- `me`, `my_edits`, `submit`, `submit_edit`
- `queue`, `stats`, `admin_list`, `admin_edit_community`
- `support_list`, `support_admin_list`, `support_mark_read`, `support_admin_mark_read`
- `suggestion_create`, `click`

Часть API-вызовов выполняется не непосредственно в App, а внутри action-фабрик из `src/utils/`. Поэтому поиск только по `App.jsx` не даёт полного списка frontend → backend связей: при проверке действия нужно искать его имя по всему `src/`.

### Полный перечень backend action

Повторный разбор `supabase/functions/api/index.ts` подтвердил 54 ветки `switch(action)`:

`check_subscription`, `community_website`, `active_promotions`, `promotion_invoice`, `my_connected_communities`, `publish_promo_post`, `category_subscriptions_get`, `category_subscriptions_save`, `me`, `vote`, `fav`, `community_stats`, `community_owner_status`, `click`, `telegram_preview`, `submit_edit`, `community_edit_detail`, `my_edits`, `submit`, `queue`, `report_submit`, `report_resolve`, `moderate_edit`, `stats`, `moderate`, `promotion_admin_list`, `promotion_admin_create`, `promotion_admin_update`, `promotion_remove`, `upload_url`, `unvote`, `notes_latest`, `notes_read`, `notes_delete_all`, `support_list`, `suggestion_create`, `support_create`, `support_reply`, `support_admin_list`, `support_admin_reply`, `support_mark_read`, `support_admin_mark_read`, `support_admin_status`, `admin_set_owner_verified`, `admin_community_insights`, `admin_edit_community`, `admin_freeze`, `admin_delete`, `admin_purge`, `admin_restore`, `admin_list`, `staff_list`, `staff_search`, `staff_set_role`.

Это контрольный список backend-контрактов. При изменении action нужно проверить все frontend-вызовы в App, utils и компонентах, а также SQL-объекты, которые action читает или меняет.

### Объекты Supabase, к которым обращается основной API

По прямым обращениям `.from(...)` в API обнаружены:
- таблицы: `communities`, `categories`, `category_subscriptions`, `category_notification_deliveries`, `profiles`, `promotions`, `bot_connected_chats`, `audit_log`, `community_reports`, `notifications`, `community_edit_revisions`, `support_tickets`, `support_messages`, `improvement_suggestions`, `community_click_events`, `votes`;
- Storage bucket: `community-media`.

Этот список отражает прямые обращения API, но не заменяет анализ SQL-функций: RPC и триггеры могут обращаться к дополнительным таблицам и вызывать другие функции.

### Что ещё не считается проверенным

- Полная матрица каждого компонента: все входящие props, callbacks и места повторного использования.
- Полная карта SQL-функций, триггеров, RLS policies и их внутренних вызовов.
- Фактические определения объектов в production Supabase и список реально применённых миграций.
- Полный ручной прогон пользовательских и административных сценариев внутри Telegram.

Эти пункты остаются следующими слоями аудита. Нельзя считать их закрытыми только потому, что GitHub Actions успешно собрал и опубликовал frontend.


## 15. Backend API → Postgres RPC: подтверждённые связи

В `supabase/functions/api/index.ts` вызовы RPC проходят через общий helper `rpc(functionName, args)`, который вызывает `db.rpc(functionName, args)` и централизованно преобразует ошибки БД в API-ошибки. Поэтому обычный поиск только по `.rpc(` пропускает большую часть реальных связей: нужно искать также `rpc("tx_...")` и смотреть action-контекст.

Подтверждённые прямые связи action → SQL function:

| API action | Postgres RPC |
|---|---|
| `me` | `tx_me` |
| `vote` / `unvote` | `tx_vote` / `tx_unvote` |
| `fav` | `tx_fav` |
| `community_stats` | `tx_community_stats` |
| `click` | `tx_rate_limit_consume`, `tx_track_click` |
| `promotion_invoice` | `tx_rate_limit_consume` |
| `telegram_preview` | `tx_rate_limit_consume` |
| `upload_url` | `tx_rate_limit_consume` |
| `category_subscriptions_save` | `tx_save_category_subscriptions` |
| `submit_edit` | `tx_owner_community_edit_detail`, `tx_submit_community_edit` |
| `community_edit_detail` | `tx_owner_community_edit_detail` |
| `my_edits` | `tx_my_community_edits` |
| `submit` | `tx_submit_multi` |
| `queue` | `tx_queue`, `tx_edit_queue` |
| `report_resolve` | `tx_resolve_report` |
| `moderate_edit` | `tx_review_community_edit` |
| `stats` | `tx_stats` |
| `moderate` | `tx_moderate` |
| `admin_freeze` | `tx_admin_freeze_with_reason` |
| `admin_delete` | `tx_admin_delete_with_reason` |
| `admin_purge` | `tx_admin_purge_with_reason` |
| `admin_restore` | `tx_admin_restore_with_reason` |
| `admin_list` | `tx_admin_communities` |

Общий `tx_rate_limit_consume` — поперечная зависимость нескольких API-сценариев. Его изменение может повлиять на лимиты голосования, переходов, предпросмотра, загрузки и создания заказа продвижения; отдельно проверять исключения для главного администратора.

### SQL-функции и триггеры, подтверждённые в ключевых миграциях

- Поиск: `tx_catalog` переопределяется миграциями адаптивного поиска и более ранними миграциями каталога. При изменении поиска нужно учитывать последнюю версию функции, а не только первую миграцию, где она появилась.
- Редактирование: `tx_submit_community_edit`, `tx_my_community_edits`, `tx_edit_queue`, `tx_review_community_edit`, `tx_owner_community_edit_detail`.
- Модерация/жалобы: `tx_admin_freeze_with_reason`, `tx_admin_restore_with_reason`, `tx_admin_delete_with_reason`, `tx_resolve_report`.
- Архив/удаление: миграция архивирования переопределяет часть admin-функций и добавляет `tx_admin_purge_with_reason`; проверять цепочку delete → restore → purge вместе.
- Публикации и боты: `tx_submit_multi`, `tx_submit_multi_complete`, `tx_submit`, `tx_queue`; поздние миграции расширяют типы публикаций и проверку username ботов.
- Лимиты: `tx_rate_limit_consume`; отдельная миграция добавляет исключение для master admin.
- Подписки: `tx_save_category_subscriptions`, таблицы `category_subscriptions` и `category_notification_deliveries`.
- Рекламные слоты: `assign_promotion_slot`, `restore_preempted_promotion`; триггеры `promotions_assign_slot_before_write` и `promotions_restore_preempted_after_finish`. Миграции меняют распределение пяти слотов и поведение временного замещения.

Это подтверждённая выборка ключевых миграций и RPC-связей, а не полная инвентаризация всех SQL-объектов. В частности, политики RLS, индексы, ограничения и внутренние вызовы каждой функции требуют отдельной проверки перед конкретным SQL-изменением.


## 16. Frontend action-фабрики → API: прямые вызовы

Повторно проверены основные фабрики в `src/utils/` и hook управления сотрудниками. Ниже — API actions, которые вызываются непосредственно через переданный в фабрику `api()`:

| Frontend модуль | API actions |
|---|---|
| `communityInteractionActions.js` | `fav`, `community_website` |
| `connectedCommunityActions.js` | `my_connected_communities`, `telegram_preview` |
| `publicationActions.js` | `community_stats`, `community_edit_detail`, `upload_url` |
| `communityModerationActions.js` | `report_submit`, `report_resolve`, `moderate_edit` |
| `moderationFlowActions.js` | `moderate`, `community_owner_status` |
| `adminCommunityActions.js` | `admin_community_insights`, `admin_set_owner_verified` |
| `promotionAdminActions.js` | `promotion_admin_create`, `promotion_admin_update` |
| `promoPostActions.js` | `my_connected_communities`, `publish_promo_post` |
| `supportActions.js` | `support_create`, `support_reply`, `support_admin_reply` |
| `supportTicketActions.js` | `support_mark_read`, `support_admin_mark_read`, `support_admin_status` |
| `useStaffActions.js` | `staff_list`, `staff_search`, `staff_set_role` |

`communityAdminModerationActions.js` не вызывает `api()` напрямую: его действия нужно прослеживать через переданные callbacks и места сборки зависимостей в `App.jsx`. Это пример того, почему простой поиск API-строк не заменяет анализ всей цепочки.

Голосование `vote/unvote`, а также многие чтения списков/профиля и уведомлений вызываются напрямую из `App.jsx`. Некоторые actions из backend не обязаны иметь отдельную фабрику: часть вызывается непосредственно из компонента-координатора или через callback.

При изменении action-фабрики проверять не только её API-вызовы, но и объект зависимостей, который передаёт App, и компонент, которому App передаёт возвращённые callbacks.


## 17. Контракты React-компонентов: App.jsx → страницы и модальные окна

Проверены фактические JSX-вызовы в `src/App.jsx` и соответствующие объявления props в компонентах. Это фиксирует не только то, что компонент ожидает, но и то, что родитель действительно ему передаёт.

### Основные страницы

| Компонент | Основные передаваемые данные и callbacks | Связанные сценарии |
|---|---|---|
| `HomePage` | `PromotionCarousel`, `CommunityCard`, `communityCardProps`, `promotionSlides`, `setPromotionOpen`, `surpriseState`, `startSurprise`, refs рулетки, поиск, `loadPublic`, `notify`, `homeCommunities` | Главная, рекламный carousel, случайное сообщество, поиск |
| `CatalogPage` | категории и фильтры, `selectCatalogCategory`, `query/setQuery`, `loadPublic`, `notify`, `filtered`, `CommunityCard`, `communityCardProps` | Каталог, категории, фильтрация и поиск |
| `AddCommunityPage` | `add/setAdd`, `submitCommunity`, подключённые чаты, выбор приватного chat ID, Telegram preview refs/loading, image file/preview, категории | Добавление сообщества/бота, выбор подключённого чата, получение Telegram-данных и загрузка изображения |
| `RatingPage` | вид рейтинга, метрика, период, загрузка/данные leaderboard, `openCommunity`, категории и форматирование | Рейтинг сообществ и ботов |
| `PublicationAnalyticsPage` | выбранная публикация, статистика и loading, `setTab`, `openTelegram`, `openPromoPostForCommunity`, `openEditPublication` | Детальная аналитика публикации, переход в Telegram, рекламный пост, редактирование |

### Общие props карточки сообщества

В App собирается единый объект `communityCardProps`:
- `cardThemes`, `avatarUrl`, `categories`, `categoryNames`, `fmt`;
- `onOpenCommunity`, `onOpenTelegram`, `onVote`;
- `voteNoticeIds`, `votedIds`.

Он передаётся на главную, в каталог и страницы голосов/избранного. Поэтому изменение интерфейса `CommunityCard` необходимо сверять со всеми местами, где используется `communityCardProps`, а также с компонентом `CommunityCard.jsx`. Это общая точка влияния для нескольких экранов.

### Модальные окна и административные сценарии

| Компонент | Передаваемые контракты | Риск при изменении |
|---|---|---|
| `PromoPostWizard` | состояние шага, выбранное сообщество, `start`, список чатов, `chooseChat`, текст, `publish`, результат | Порядок выбора чата и публикации в Telegram |
| `EditCommunityModal` | `editing`, `draft/setDraft`, `submit`, категории, причина админского изменения, image preview/file callbacks | Сохранение черновика и отправка на модерацию; не путать с прямым админским редактированием |
| `ModerationQueue` | очередь, `canModerate`, `loadAdmin`, выбор элемента, `moderateEdit`, `moderate`, reject state | Очередь новых публикаций, правок и жалоб |
| `QueueDetailModal` | выбранная запись, разрешения, комментарии и выбор действия по жалобе, `resolveCommunityReport`, Telegram open callbacks, `moderateEdit`, `moderate` | Решение по жалобе и модерация редактирования — разные ветки, не объединять без проверки |
| `CommunityDetailModal` | детали сообщества, admin status/actions, verified state, insights, Telegram/external open, голосование и избранное, жалоба | Центральная точка действий над сообществом для пользователя и администрации |
| `CommunityReportModal` | режим жалобы, категория/причина, `startOwnerCommunityRequest`, `submitCommunityReport` | Пользовательская жалоба и запрос владельца на изменение профиля |
| `SupportAdminModal` | выбранный тикет, список/фильтр, unread, `loadAdmin`, `openTicket`, `replyTicket`, `setStatus` | Ответы поддержки, статусы и маркеры прочтения |

### Контрактные правила для будущих изменений

1. Если добавляется/переименовывается prop компонента, проверить и объявление компонента, и все JSX call sites. Не считать изменение завершённым после правки только одной стороны.
2. Если prop — callback, проследить его до исходной функции в App, затем до action-фабрики/API/SQL, если callback меняет серверные данные.
3. Для `CommunityCard` проверять все экраны, использующие общий `communityCardProps`, а не только главную.
4. Для модерации отдельно проверять новую публикацию, редактирование профиля и жалобу: у них общие экраны/очередь, но разные действия и SQL-контракты.
5. Для `AddCommunityPage` проверять связку Telegram preview → connected chat selection → image upload → submit; отдельная правка одного state setter может нарушить весь сценарий.
6. Для рекламного поста проверять wizard и серверную публикацию вместе; для покупки продвижения — отдельно purchase modal, invoice, webhook оплаты и назначение слота.

Список выше покрывает ключевые страницы и модальные окна, которые были разобраны в этом проходе. Остальные компоненты (профиль, уведомления, поддержка пользователя, предложения, подписки категорий, рекламная админка и сотрудники) остаются отдельными группами для следующего прохода.


## 18. Контракты остальных страниц и административных компонентов

Дополнительно сверены объявления props и реальные вызовы из App для оставшихся основных экранов.

### Профиль и пользовательские разделы

| Компонент | Props/callbacks | Сквозная связь |
|---|---|---|
| `ProfilePage` | Telegram user, `me`, мои сообщества, unread counters, `setTab`, переходы к поддержке, `loadAdmin`, `notify` | Навигационный центр профиля; часть переходов открывает другие вкладки и загружает данные |
| `MyPublicationsPage` | `myCommunities`, `openPublication`, `fmt`, `STATUS` | Список своих публикаций → аналитика/детальная страница |
| `MyVotesPage` | `votedCommunities`, `CommunityCard`, общий `communityCardProps` | Повторное использование общей карточки |
| `MyFavoritesPage` | `favCommunities`, `CommunityCard`, общий `communityCardProps` | Повторное использование общей карточки |
| `NotificationsPage` | `unreadNotes`, `notesDeleting`, `deleteAllNotes` | Уведомления и массовое удаление |
| `SupportPage` | список/выбранный тикет, reply draft, создание тикета, category/subject/message, загрузка и callbacks | Полный пользовательский цикл поддержки: список → тикет → ответ/создание |
| `SuggestionsPage` | `suggestionDraft`, `setSuggestionDraft`, `suggestionSending`, `submitSuggestion` | Предложение улучшений |
| `CategorySubscriptionsPage` | `categories`, `api`, `notify`, Telegram gate | Самостоятельный экран подписок на категории, вызывает API через переданную функцию |

### Административные компоненты

| Компонент | Контракт | Важные зависимости |
|---|---|---|
| `StaffManagement` | загрузка/поиск сотрудников, query state, saving state, `changeStaffRole`, список сотрудников | Рендерится только для `master_admin`; backend actions `staff_list/search/set_role` |
| `AdminMetrics` | `stats`, `fmt` | Только отображение статистики; источник данных загружается выше |
| `AdminCommunities` | сгруппированные `data` и `actions` | Вложенный контракт-объект; при переименовании ключей проверять и передачу из App, и деструктуризацию внутри компонента |
| `PromotionSlots` | rows, форматирование, avatar URL, `onAdd`, `onOpen` | Список слотов → создание/детали рекламного размещения |
| `PromotionComposer` | поиск и выбор community, duration, allowReplacement, saving, activeCount, `createPromotion` | Создание административного размещения |
| `PromotionDetail` | selected, confirm, изменение срока, категории, avatar URL, `confirmAction` | Изменение/подтверждение/удаление рекламного размещения |
| `PromotionPurchaseModal` | open state, initData, community ID, communities, duration, `startPurchase` | Пользовательская покупка → invoice/Telegram Stars/webhook |
| `ModerationActionModals` | report action state, choice/reason, `resolveCommunityReport`, community action state, `submitCommunityAction` | Отдельные процессы решения жалобы и админского действия над сообществом |
| `RejectModal` | rejecting/reason state, `moderateEdit`, `moderate` | Отклонение правки и модерация публикации используют разные callback |

### Особые контрактные формы

- `AdminCommunities` получает не плоский набор props, а два объекта `data` и `actions`. Изменения ключей этих объектов должны синхронно отражаться с обеих сторон.
- `CategorySubscriptionsPage` получает саму функцию `api`, в отличие от большинства страниц, где передаются готовые callbacks. При изменении API helper важно проверить этот компонент отдельно.
- `PromotionPurchaseModal` и административные `PromotionComposer/PromotionDetail/PromotionSlots` относятся к одной предметной области promotions, но используют разные сценарии и разные callbacks. Не переносить логику покупки в административные действия или наоборот.
- `ProfilePage` и `SupportPage` связаны через выбранный ticket ID и открытие поддержки из профиля; проверять оба компонента при изменении маршрута поддержки.
- `NotificationsPage` и `ProfilePage` используют unread counters, но удаление уведомлений и переходы профиля — разные контракты.

### Сводная оценка связности

На текущем уровне анализа `App.jsx` — composition root: он владеет большим количеством состояния и связывает страницы с серверными действиями. Страницы в основном отображают данные и вызывают callbacks, однако отдельные экраны (`CategorySubscriptionsPage`) получают API напрямую. Наиболее широкие зоны влияния при будущих изменениях:
1. `CommunityCard` и `communityCardProps` — главная, каталог, голоса, избранное.
2. `App.jsx` — сборка props для всех страниц и модальных окон.
3. `Promotion*` — пользовательская покупка, админское управление слотами, webhook оплаты и SQL-триггеры.
4. `ModerationQueue/QueueDetailModal/ModerationActionModals` — несколько разных процессов модерации и жалоб.
5. `ProfilePage/SupportPage/SupportAdminModal` — пользовательская и административная стороны тикетов.
