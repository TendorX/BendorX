# Bendor-X

Каталог Telegram-сообществ в формате Telegram Mini App.

## Проект

- Интерфейс: React + Vite
- Публикация: GitHub Pages через GitHub Actions
- Авторизация и данные: Supabase
- Telegram-бот: [@BendorX_bot](https://t.me/BendorX_bot)

## Публичная версия

https://tendorx.github.io/BendorX/

## Локальная разработка

```bash
npm ci
npm run dev
```

Production-сборка и тесты:

```bash
npm run build
npm test
```

## Документация

Полная инструкция разработчика находится в [карте документации](docs/README.md). Начните с неё: там указано, какой документ читать для конкретной задачи.

- [Архитектура и устройство проекта](docs/ARCHITECTURE.md)
- [Карта API-действий](docs/API_ACTIONS.md)
- [База данных](docs/DATABASE.md)
- [План будущих доработок](docs/FUTURE_WORK.md)
- [Правила разработки](CONTRIBUTING.md)

## Публикация

При push в ветку `main` GitHub Actions собирает приложение в `dist/`, проверяет production output и публикует готовую сборку в GitHub Pages. Ветка `refactor/project-structure` предназначена для проверки изменений и сама по себе не разворачивается на production.
