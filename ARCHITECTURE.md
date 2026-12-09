# Bendor-X — карта архитектуры проекта

> Документ описывает фактическую структуру ветки `main` и обновляется по мере поэтапного выделения функций. Проверенные детали SQL и production Supabase отмечены отдельно в соответствующих разделах.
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
3. устанавливает зависимости;
4. выполняет regression tests через `npm test`;
5. собирает production app через `npm run build`;
6. проверяет production output и публикует `dist/` в GitHub Pages.

В `package.json` есть scripts `dev`, `test` (встроенный Node.js test runner) и `build`; отдельного lint-скрипта нет.

`.github/workflows/gpt-preview.yml` относится к отдельной preview-ветке `GPT-version-2-auto-card-background`, не к production-деплою `main`.

В репозитории также есть `web/` с собранными JS/CSS-артефактами. Текущий production workflow собирает сайт из Vite в `dist/`, а не публикует `web/`. Поэтому при изменениях исходников ориентируемся на `src/`, а не редактируем minified-файлы в `web/assets/` как первоисточник.

## 3. Frontend: где что находится

### Центральный координатор

`src/App.jsx` — главный координатор приложения. Здесь пока сосредоточены:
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
| `src/features/rating/useLeaderboard.js` | состояние рейтинга и загрузка данных через существующий RPC `tx_leaderboard` |
| `src/features/promotions/usePromotionAdminData.js` | состояние списка административных рекламных размещений и загрузка через API action `promotion_admin_list` |
| `src/features/promotions/usePromotionAdminManagement.js` | состояние формы/деталей административных баннеров и действия создания, изменения срока и снятия; использует существующие API actions и загрузчики |
| `src/styles.css` | глобальные стили всех страниц, карточек, модалок, адаптивности и анимаций |

### Компоненты страниц

| Файл | Назначение |
|---|---|
| `src/components/HomePage.jsx` | главная, рекламная карусель, рулетка, список каналов/чатов и ботов |
| `src/components/CatalogPage.jsx` | каталог, фильтр категорий, поиск, переключение боты/сообщества |
| `src/components/CategorySubscriptionsPage.jsx` | подписки пользователя на уведомления по категориям |
| `src/components/AddCommunityPage.jsx` | форма добавления, выбор подключённого Telegram-чата, загрузка превью |
| `src/components/RatingPage.jsx` | интерфейс рейтинга и переключатели типа/метрики/периода; данные и загрузчик передаются из `src/features/rating/useLeaderboard.js` |
| `src/components/ProfilePage.jsx` | профиль и переходы в пользовательские разделы |
| `src/components/MyPublicationsPage.jsx` | публикации пользователя |
| `src/components/MyVotesPage.jsx` | сообщества, за которые пользователь голосовал |
| `src/components/MyFavoritesPage.jsx` | избранное |
| `src/components/PublicationAnalyticsPage.jsx` | статистика публикации и действия с ней |
| `src/components/NotificationsPage.jsx` | уведомления; действие удаления всех уведомлений передаётся из `src/features/notifications/useNotificationActions.js` |
| `src/components/SupportPage.jsx` | пользовательская поддержка |
| `src/components/SuggestionsPage.jsx` | форма отправки предложений по улучшению; состояние и submit-handler вынесены в `src/features/suggestions/` |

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
| `src/utils/promoPostActions.js` | выбор подключённого чата и публикация рекламного поста |
| `src/features/support/useSupportState.js` | состояние пользовательского и административного центра поддержки |\n| `src/features/support/useSupportActions.js` | создание/открытие обращений, ответы, постраничная загрузка тикетов/сообщений, read watermark и single-flight polling: 5 секунд при открытом диалоге, 30 секунд вне него |
| `supabase/functions/api/supportConversationFlow.js` | изолированный unit-test helper для пятиминутного интервала; production-решение о доставке выполняют транзакционные support RPC |
| `supabase/functions/api/index.ts` (`support_admin_status`) | системный Telegram-отчёт о взятии обращения в работу/возврате из архива с именем и ролью сотрудника; повторные и конкурентные переходы дедуплицируются |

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
| Поддержка | `support_list`, `support_conversation`, `support_create`, `support_reply`, `support_admin_list`, `support_admin_conversation`, `support_admin_reply`, `support_mark_read`, `support_admin_mark_read`, `support_admin_status` |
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
`SupportPage` и `SupportAdminModal` → `src/features/support/useSupportState.js` + `useSupportActions.js` → support API actions → `support_tickets/support_messages` → обновление списков, unread-флагов и статусов.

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
| `RatingPage` | интерфейс рейтинга; состояние и `loadLeaderboard` находятся в `src/features/rating/useLeaderboard.js`; `openCommunity`, категории и форматирование остаются в App | Рейтинг сообществ и ботов |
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
| `SuggestionsPage` | `suggestionDraft`, `setSuggestionDraft`, `suggestionSending`, `submitSuggestion` из `useSuggestionState` и `useSuggestionActions` | Форма остаётся в `src/components/`; draft/loading и отправка изолированы в `src/features/suggestions/`; action `suggestion_create` и таблица `improvement_suggestions` без изменений |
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


## 19. SQL/Postgres audit — checked-in migrations

**Audit baseline:** source branch `main` at commit `ce95eca1f85e084cc9cde8377c58e62e52a3cb3d`; 53 SQL files reviewed. A read-only inspection of the connected Supabase project was also performed: live migration history, public/private table schemas, RLS policies, table/function ACLs, key function definitions, and promotion triggers. No database writes or application-code changes were made. Findings below distinguish repository-source drift from confirmed live production state.

### 19.1 Migration ordering and replayability

- The legacy sequence contains duplicate prefixes: `006_*`, `007_*`, and `008_*`. Filenames sort deterministically, but the numeric prefix alone does not define a unique migration order. Timestamped migrations follow the legacy sequence.
- The migration set is **not self-contained for a blank database**. The tracked files reference `public.api_rate_limits`, `public.promotions`, and `public.community_reports`, but no `CREATE TABLE` statement for these tables was found in the 53 checked-in migration files. Live Supabase confirms all three tables exist. The live database also contains private payment tables (`private.promotion_payment_ledger`, `private.promotion_payment_events`, `private.promotion_payment_outbox`) whose schema is not represented in the current `main` migration directory.
- Several files contain missing statement terminators between adjacent function definitions/statements:
  - `20261129153257_community_profile_edit_moderation.sql`: the first three function definitions are followed by another `CREATE FUNCTION` without a semicolon after the closing dollar quote.
  - `20261129153314_community_edit_owner_detail.sql`: the function definition is followed by `REVOKE` without a semicolon.
  - `20261129153616_community_edit_review_safety_fix.sql`: the first function definition is followed by another `CREATE FUNCTION` without a semicolon.
  These are source-level migration replay blockers unless the files were edited outside the repository or applied in a nonstandard/manual way. The final function at end-of-file is not counted as a confirmed separator issue.
- `20261204084500_allow_bot_type_in_community_edits.sql` resolves `public.tx_submit_community_edit_with_changes(bigint,bigint,jsonb)` through `regprocedure`. That implementation is absent from the current `main` migration directory, but it **does exist in the live database**. Live `tx_submit_community_edit` is a wrapper that delegates to `tx_submit_community_edit_with_changes`; the live implementation permits `bot` and records changed fields. The database history contains an additional atomic edit migration (`atomic_community_edit_submission_report`) not represented by a same-named file in `main`. Therefore the source tree is incomplete, but the live bot-edit path is not currently showing the source-only rejection mismatch.
- A successful Pages build does not validate or apply SQL migrations. The successful workflow run for the documentation commit only confirms the frontend build/deploy workflow.

### 19.2 Core schema and RLS patterns

- `001_init.sql` creates the initial core tables: `profiles`, `categories`, `communities`, `votes`, `favorites`, `notifications`, `settings`, and `audit_log`. It enables RLS, revokes client table access, grants `service_role`, and installs a deny-all policy for `anon` and `authenticated` on those tables.
- `002_repair.sql` adds soft-delete and notification-read columns, updates the voting/favorites/catalog/profile/moderation RPCs, and explicitly restricts server-only functions such as `tx_track_click`, `tx_unvote`, `tx_notes_read`, and admin delete/restore/list RPCs to `service_role`.
- Later migrations add RLS-protected service-managed tables for click events, community edit revisions, connected bot chats, support tickets/messages, and category subscriptions/delivery records.
- `20261204213000_create_improvement_suggestions.sql` enables RLS on `improvement_suggestions`, but does not explicitly revoke client table privileges or add a deny-all policy. RLS with no applicable policy is default-deny, but the table ACL should still be checked in the live database.
- For `bot_connected_chats`, RLS is enabled and `anon`/`authenticated` are revoked; the migration does not explicitly revoke `PUBLIC`. Verify effective ACLs in production rather than assuming defaults.
- The tracked migration set does not provide enough information to certify RLS/ACLs for the assumed pre-existing tables `promotions`, `community_reports`, and `api_rate_limits`.

### 19.3 SECURITY DEFINER and function grants

- `001_init.sql` performs a dynamic ACL pass over the `tx_*` functions that exist at that point: revoke from `PUBLIC`, `anon`, and `authenticated`; grant to `service_role`; then selectively expose `tx_categories` and `tx_catalog` to client roles. This is a one-time pass, not a default-privilege rule for future functions.
- Most later server-only RPCs explicitly revoke client execution and grant `service_role`. Public catalog/category and leaderboard reads are explicitly granted to `anon`/`authenticated`.
- **Source-level ACL gap, live state verified safe:** `20261204082900_add_telegram_bot_kind.sql` creates `public.tx_submit_multi_complete(...)` as `SECURITY DEFINER` without an explicit revoke/grant in that file. PostgreSQL normally grants function EXECUTE to `PUBLIC` unless default privileges override it. The live database ACL was checked: `anon_execute=false`, `authenticated_execute=false`, `service_role_execute=true` (ACL lists only `postgres` and `service_role`). The live `tx_submit_multi` is a wrapper around `tx_submit_multi_complete`. No active client-execution exposure was found; preserve the live ACL if this function is changed.
- Several admin/report functions are initially created before the later service-role-only ACL migration `20261130055539_restrict_admin_community_rpc_to_service_role.sql`. Final effective grants depend on that migration having been applied successfully.
- Security-definer functions generally set an explicit `search_path`; many use an empty path and schema-qualify objects. Exceptions include legacy functions with `public, pg_temp` or trigger functions with an explicit `public, pg_temp` path. Review any future function for safe path and schema-qualified object references.

### 19.4 Bot edit and submission paths — source vs live database

- Current Edge API `submit_edit` calls `tx_submit_community_edit`; live `tx_submit_community_edit` delegates to `tx_submit_community_edit_with_changes`.
- The current `main` SQL source does not include the atomic implementation that exists in production. The live implementation validates `kind` against `channel`, `group`, `supergroup`, and `bot`, checks the bot username upstream, validates category scope, serializes the profile/account rows with `FOR UPDATE`, and records `changed_fields` in the audit log. The current bot edit flow is therefore supported in the live database.
- Current Edge API `submit` calls `tx_submit_multi`. In the live database this is a wrapper around `tx_submit_multi_complete`, which handles private links, website URL, card appearance, owner verification, and admin immediate approval. This is more complete than the current `main` SQL source suggests.
- Do not replace these live atomic functions with the older definitions in `main`; first recover and version the missing production migrations.

### 19.5 Promotion-slot trigger — repository drift vs live state

- In the current `main` filename order, `20261130180000_create_five_slot_promotion_carousel.sql` appears after the admin replacement migrations and replaces `assign_promotion_slot()` with a simpler allocator. Replaying these files in filename order would remove the admin slot-4 and paid-preemption branches.
- The **live database does not have that regression**. Its migration history shows the five-slot base migration applied earlier (`20261130142012`), followed by the temporary admin replacement and slot-order migrations. The live `assign_promotion_slot()` definition was read and includes: admin banner pinned to slot 4, paid placements preferring 1/2/3/5, replacement of opted-in admin banners when all slots are full, and restoration metadata. Both live triggers (`promotions_assign_slot_before_write`, `promotions_restore_preempted_after_finish`) exist.
- Conclusion: production behavior is currently correct; the checked-in migration filenames/order are not a reliable replay representation of production. Do not replay or reorder these migrations against production.

### 19.6 Rate limiting and adaptive search

- `20261204165147_master_admin_rate_limit_exemption.sql` defines `tx_rate_limit_consume()` and reads/writes `public.api_rate_limits`; the checked-in migrations contain no creation of that table. The live table exists, has primary key `(action_key, actor_tid)`, RLS enabled, and no direct `anon`/`authenticated` table privileges. The function is `SECURITY DEFINER`, and its live ACL is service-role-only. The Edge API calls it for promotion invoice creation, click tracking, Telegram preview, upload, and other throttled actions.
- The same rate-limit RPC is called by the vote-restoration branch in `002_repair.sql`.
- Adaptive search is enabled by `pg_trgm` in schema `extensions`; the final `tx_catalog` uses `extensions.word_similarity()` for title/username fuzzy matching. No trigram GIN/GiST index for title or username was found in the checked-in migrations. Since the function compares the similarity result directly rather than using an indexable trigram operator, fuzzy matching may require scanning candidate approved communities. This is a performance concern to measure against real catalogue size, not a correctness failure.
- `20261204101500_leaderboard_separate_bots_communities.sql` changes `tx_leaderboard` from three to four arguments by dropping and recreating it with `p_kind`; current `src/App.jsx` passes `p_kind`, so the frontend call matches the latest tracked signature.

### 19.7 Key SQL workflows mapped

- Vote/unvote: `tx_vote` / `tx_unvote`; vote history is preserved using `votes.valid`, and reactivation updates the vote timestamp. Rate-limit dependency applies to reactivation.
- Community submission: Edge API `submit` → `tx_submit_multi` → service-role updates for private link, owner verification, and card/site fields. The final `tx_submit_multi` implementation is replaced several times; the latest tracked version in `20261130055714_keep_archived_community_usernames_reserved.sql` reserves usernames even for archived rows and gives master admins/admins immediate approval.
- Community profile edit: Edge API `submit_edit` → `tx_owner_community_edit_detail` → `tx_submit_community_edit` → `community_edit_revisions` → `tx_review_community_edit`; approvals update the original community row, preserving its ID and vote relations.
- Moderation and reports: `tx_moderate`, `tx_admin_freeze_with_reason`, `tx_admin_restore_with_reason`, `tx_admin_delete_with_reason`, `tx_admin_purge_with_reason`, and `tx_resolve_report`. Archive uses `deleted_at/status='deleted'`; permanent purge physically deletes and relies on FK cascade behavior.
- Promotions: `assign_promotion_slot` and `restore_preempted_promotion` triggers serialize slot allocation with advisory lock `72931042`; inspect both trigger definitions and final function body together before any promotion change.
- Category notifications: `tx_save_category_subscriptions` validates active community vs bot category namespaces, replaces a user's subscription set, and writes through service-role-only RPC.

### 19.8 Follow-up checks before any SQL change

1. Reconcile the 66 live migration-history entries with the 53 current SQL files in `main`; identify and restore the missing atomic/payment migrations into version control before future database changes.
2. Keep the live service-role-only ACLs on server RPCs and the public-read ACLs on catalog/category/leaderboard/media RPCs.
3. Review the Supabase critical RLS-disabled advisory for the three `private.promotion_payment_*` tables; direct role checks currently show no schema USAGE or table privileges for `anon`, `authenticated`, or `service_role`, but the RLS setting remains a defense-in-depth gap.
4. Review the seven unindexed foreign keys and 15 currently unused indexes from the performance advisor; do not drop indexes based only on low-traffic/early-project statistics.
5. Do not replay, reorder, or rewrite production migration history. Any corrective work must be a new migration based on the live schema and first reconciled with the missing migration source.


### 19.9 Live Supabase verification (read-only)

**Connected project state checked:** project `TendorX`, PostgreSQL 17.11, status `ACTIVE_HEALTHY`. The live migration history contains **66 applied entries**, while current `main` has **53 SQL files**. There are **26 applied migration names with no matching filename in current `main`**: `permanent_admin_community_deletion`, `expand_community_card_colors`, `admin_community_submission_without_moderation`, `create_community_reports`, `grant_service_role_community_reports`, `retain_admin_removed_communities`, `normalize_legacy_deleted_community_status`, `backfill_frozen_community_admin_metadata`, `add_profile_photo_urls`, `align_profile_roles`, `revoke_excess_community_report_privileges`, `harden_tx_categories`, `durable_promotion_payment_ledger`, `serialize_favorite_toggles`, `guard_moderation_pending_status`, `atomic_support_workflows`, `atomic_staff_role_changes`, `lock_staff_authorization_admin_actions`, `lock_submission_role_check`, `atomic_owner_verification`, `atomic_admin_community_edit`, `atomic_community_edit_submission_report`, `atomic_community_submission`, `serialize_vote_lifecycle_with_community_status`, `audit_admin_promotion_removal`, and `serialize_favorite_lifecycle`. Some older migrations may have been renamed or replaced in source; the important fact is that current `main` is not a one-to-one record of the live migration history. The live history begins with a migration named `005_leaderboard_visits`; the legacy `001`–`004` files are not represented as matching entries in that history.

#### Live schema and access controls

- Live public schema contains the expected operational tables, including `api_rate_limits`, `promotions`, and `community_reports`; all were absent as table-creation statements from the current 53-file migration set.
- All inspected public tables have RLS enabled. Direct table privilege checks showed no `SELECT` or `INSERT` privileges for `anon` or `authenticated`; service-role access is present for application tables. `api_rate_limits` is deliberately not directly granted to service_role either; the privileged rate-limit function accesses it as its owner.
- The live `pg_policies` catalog shows explicit deny-all client policies on the original core tables and no policies on several service-only tables. For those no-policy tables, direct ACL checks showed no client grants, so current direct table access is denied.
- Live `tx_submit_multi_complete`, `tx_submit_multi`, `tx_submit_community_edit`, `tx_submit_community_edit_with_changes`, `tx_rate_limit_consume`, admin/report RPCs, and category subscription RPCs were checked. Sensitive write/admin functions are service-role-only; `tx_catalog`, `tx_categories`, `tx_leaderboard`, and `tx_media` are the four intentional public read RPCs flagged by the Supabase security advisor because they are `SECURITY DEFINER` and executable by anon/authenticated.
- Live triggers on `votes`, `favorites`, and `promotions` include `tx_limit_vote`, `tx_limit_favorite`, `promotions_assign_slot_before_write`, and `promotions_restore_preempted_after_finish`. Vote/favorite limit triggers call `tx_rate_limit_consume`; `tx_vote`, `tx_unvote`, and `tx_fav` lock the actor and community rows with `FOR UPDATE` in the live definitions.

#### Payment ledger and Supabase advisor findings

- Live private-schema tables exist: `private.promotion_payment_ledger`, `private.promotion_payment_events`, and `private.promotion_payment_outbox`. The live `tx_promotion_payment_success` function uses these to record Telegram payment events, reconcile charge IDs, activate a promotion or queue a refund/review state, and enqueue buyer/admin notifications.
- **Critical advisor finding:** Supabase reports RLS disabled on all three `private.promotion_payment_*` tables. A separate live privilege check showed `anon` and `authenticated` have **no USAGE on schema `private` and no table privileges**; `service_role` also has no direct table grants. Thus the checked roles cannot directly reach these tables through ordinary schema/table privileges at present, but RLS is still disabled and the advisor correctly flags a defense-in-depth gap. Do not blindly enable RLS: first determine the intended owner/function access model and add appropriate policies/grants if needed. No remediation was applied.
- Supabase security advisor also reports four intentional public `SECURITY DEFINER` read RPCs (`tx_catalog`, `tx_categories`, `tx_leaderboard`, `tx_media`) and eight RLS-enabled/no-policy tables. The latter currently have no client table privileges, so they are not direct client-access paths.
- Performance advisor reports seven foreign keys without covering indexes: `categories.parent_id`, `communities.category_id`, `communities.owner_tid`, `community_reports.reporter_tid`, `community_reports.resolved_by`, `favorites.tid`, and `promotions.community_id`. It also reports 15 unused indexes. These are review candidates, not automatic changes; the live tables currently contain relatively small row counts and index usage may be low because of project age.
- The live private payment ledger/outbox and atomic migration group are not fully described by current `main`; recover their original migration SQL and add it to the repository through a carefully reconciled documentation/source-control process before making future payment or concurrency changes.


#### API contract and Storage checks

- Compared the current Edge Function's RPC call names with the live `public` function catalog: **all 24 distinct RPC names called by `supabase/functions/api/index.ts` exist in production**. The four direct frontend RPCs (`tx_catalog`, `tx_categories`, `tx_media`, `tx_leaderboard`) also exist. This is a name-level check; individual argument payloads still need regression tests when contracts change.
- Live `tx_submit_multi` is a small wrapper around `tx_submit_multi_complete`; live `tx_submit_community_edit` similarly wraps `tx_submit_community_edit_with_changes`. These wrappers explain why the current Edge API uses the shorter RPC names while production has richer atomic implementations.
- Storage bucket `community-media` is live, public for reads, limited to **8 MiB** and MIME type `image/jpeg`. `storage.objects` has RLS enabled and no explicit policies in the live policy catalog. The bucket's public flag permits public object downloads; uploads in the application path are created through the Edge Function's service-role signed-upload flow. No storage policy changes were made.


### 19.5.1 — корректировка распределения слотов (7 декабря 2026)

Добавлена additive-миграция `20261207124628_fix_admin_promotion_slot_allocation.sql`. Она переопределяет `assign_promotion_slot()` так, чтобы admin banner, как и пользовательское размещение, занимал первый доступный слот из 1–5. Платная покупка пользователя сначала использует свободный слот; только при полной занятости всех пяти мест она может временно заместить активный admin banner с `allow_paid_replacement = true`. Административное создание не вытесняет существующие размещения. Сохранены advisory lock `72931042` и метаданные, используемые существующим `restore_preempted_promotion()` для возврата баннера в исходный слот и сдвига срока на время замещения.

**Статус production:** миграция `20261207124628_fix_admin_promotion_slot_allocation` применена к рабочей базе Supabase. `pg_get_functiondef` подтвердил новую реализацию; активные размещения не изменились (слоты 1 и 4).


### Отчёты об административных рекламных размещениях

В API action promotion_admin_create после успешной вставки записи отправляет в закрытый административный чат событие promotion_added через общий sendAdminReport. Отчёт содержит сообщество, ID размещения, слот, срок, флаг разрешённого временного замещения, администратора и время МСК. promotion_remove продолжает отправлять promotion_removed. Сбой доставки Telegram-отчёта не отменяет уже выполненное действие с баннером.


Правила жизненного цикла обращения:

- Создание пользователем создаёт один тикет со статусом `open` и отправляет одно уведомление о новом обращении.
- Пока ни один сотрудник не перевёл тикет в `in_progress` («В работе»), сотрудники могут просматривать переписку, но не могут отправлять ответы. Это проверяется и в интерфейсе, и серверным action `support_admin_reply`.
- После первого перехода в `in_progress` отвечать могут все сотрудники поддержки с правом управления обращениями (главный администратор, администратор, модератор). Тикет не закрепляется за первым сотрудником; второй администратор может подключиться без отдельного назначения.
- Только реальный первый переход в `in_progress` отправляет системный отчёт о том, кто взял обращение в работу. Повторное нажатие не создаёт дублирующий отчёт.
- Ответы сотрудников в активном обращении не переключают статус после каждой реплики. Для уведомлений действует единая пауза 5 минут: первое сообщение после тишины уведомляет другую сторону, сообщения активного диалога не создают повторные уведомления.
- Unread-индикаторы и сообщения в открытом чате обновляются polling-запросом каждые 5 секунд; вне открытого диалога — каждые 30 секунд.
- Сообщение пользователя в `resolved`/`closed` открывает тот же тикет повторно и уведомляет модерацию; для ответа сотруднику после этого снова требуется нажать «Вернуть в работу».
- Переходы и уведомления сериализуются блокировкой строки тикета (`FOR UPDATE`); уведомления создаются только при реальном изменении статуса. Ответы сотрудников обновляют активность в той же транзакции, не переключая статус.


## 14. Техподдержка: транзакции и загрузка данных

- `tx_support_create` сериализует создание обращений блокировкой профиля пользователя. Проверка лимита пяти активных тикетов и вставка тикета с первым сообщением происходят в одной транзакции.
- `tx_support_user_reply`, `tx_support_admin_reply` и `tx_support_admin_status` блокируют строку обращения на время операции. Сообщение, обновление активности/статуса и связанные in-app уведомления не могут расходиться из-за проигранного клиентского CAS.
- Ответ сотрудника разрешён только при `in_progress`; общий доступ сохраняется для ролей `master_admin`, `admin`, `moderator`. Сам ответ не меняет статус обращения.
- `tx_support_user_mark_read` и `tx_support_staff_mark_read` принимают watermark последнего фактически загруженного сообщения; сервер проверяет, что timestamp существует у сообщения именно этого обращения. Новые сообщения после watermark остаются непрочитанными, произвольная будущая дата не принимается; принадлежность обращения проверяется до проверки timestamp.
- `tx_support_user_list` и `tx_support_admin_list` возвращают страницы до 25 тикетов и unread-флаги, не загружая тела сообщений.
- `support_conversation` и `support_admin_conversation` загружают только выбранную переписку: до 50 сообщений за запрос, более ранняя история запрашивается по ID курсору. Индексы `support_messages(ticket_id,id DESC)` и `support_tickets(updated_at DESC,id DESC)` поддерживают пагинацию сообщений и очередь сотрудников.
- Polling использует single-flight guard; в каждом цикле обновляет короткие списки и только выбранные диалоги. Интервалы: 5 секунд при открытой переписке, 30 секунд в остальное время.
- Автор staff-сообщения отображается по имени профиля; Telegram ID не передаётся в интерфейс.
- SQL-реализация и порядок миграций: `20261207165659_harden_support_transactions.sql`, `20261207165725_support_paged_lists.sql`, `20261207170508_validate_support_rpc_inputs.sql`, `20261207170845_support_use_wall_clock_timestamps.sql`, `20261207171113_support_global_unread_flags.sql`, `20261207171124_support_read_watermark_unread_result.sql`, `20261207171313_validate_support_read_watermarks.sql`, `20261207171437_support_queue_and_message_pagination_indexes.sql`, `20261207171543_support_read_watermark_authorization_order.sql`.

## Пользовательская переписка техподдержки — мобильная компоновка

- Список обращений отображается на странице карточками. Выбор обращения открывает отдельное модальное окно.
- В мобильном модальном окне карточка занимает доступную область над фиксированной нижней навигацией; история сообщений прокручивается внутри карточки.
- Форма ответа закреплена отдельной нижней flex-областью и не участвует в прокрутке истории; учитывается safe-area устройства.
- Автопрокрутка после нового сообщения направлена на контейнер истории.
- Изменение ограничено пользовательским экраном; административный диалог, API, Supabase и правила обращений не затронуты.
