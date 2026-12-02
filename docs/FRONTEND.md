# Frontend: карта интерфейса

## Точка запуска

src/main.jsx создаёт React root и подключает стили. src/App.jsx — совместимая точка импорта. Основная композиция находится в src/app/App.jsx. Корневой компонент координирует состояние, hooks, экраны и модальные слои; новую предметную логику следует размещать в feature-папках.

## Карта функций

| Область | Основные файлы |
|---|---|
| Главная и случайное открытие | src/features/home/HomePage.jsx, useSurpriseDiscovery.js, useSurpriseState.js |
| Каталог | src/features/catalog/ |
| Карточка сообщества | src/features/communities/components/CommunityCard.jsx |
| Добавление сообщества | src/features/communities/AddCommunityPage.jsx и hooks/ |
| Редактирование профиля | src/features/communities/CommunityEditModal.jsx и hooks/ |
| Рейтинг | src/features/rating/RatingPage.jsx |
| Профиль и аналитика | src/features/profile/ |
| Уведомления | src/features/notifications/ |
| Модерация | src/features/moderation/ |
| Админ-панель | src/features/admin/AdminPage.jsx и соседние компоненты/hooks |
| Продвижение | src/features/promotions/ |
| Поддержка | src/features/support/ |
| Навигация | src/features/navigation/ |
| Telegram-действия | src/features/telegram/useTelegramActions.js и src/utils/telegram.js |

## Композиция приложения

src/features/app/ содержит orchestration hooks и UI-слои. AppScreenRenderer.jsx выбирает экран, AppModalLayer.jsx собирает модальные окна, AppHeader.jsx и AppMainContent.jsx формируют оболочку. appScreenProps.js, appAdminProps.js и appModalProps.js собирают props для соответствующих слоёв.

## Стили

Общая точка подключения: src/styles.css → src/styles/index.css. Тематические CSS-файлы расположены в src/styles/ и подключаются в заданном порядке. Учитывайте каскад; не переставляйте правила без визуальной проверки.

## Клиентские сервисы

- src/services/supabase/client.js — публичная конфигурация, Supabase client, Telegram WebApp и URL API.
- src/services/useApiClient.js — отправка action вместе с initData.
- src/config/appConfig.js — константы и справочники интерфейса.
- src/utils/telegram.js — обработка Telegram-ссылок.

Для изменения сценария проследите путь от UI-компонента через feature hook/action до API action. Затем проверьте соответствующий серверный handler.
