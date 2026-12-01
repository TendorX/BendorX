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
npm install
npm run dev
```

Production-сборка:

```bash
npm run build
```

## Документация разработчика

Начните с [карты документации](docs/README.md). Там собраны ссылки на описание проекта, frontend, backend, базу данных, Telegram-интеграцию и правила разработки.

- [Обзор проекта](docs/PROJECT_OVERVIEW.md)
- [Архитектура](docs/ARCHITECTURE.md)
- [Frontend](docs/FRONTEND.md)
- [Backend](docs/BACKEND.md)
- [База данных](docs/DATABASE.md)
- [Telegram](docs/TELEGRAM.md)
- [Разработка](docs/DEVELOPMENT.md)
- [Карта API-действий](docs/API_ACTIONS.md)
- [Технический аудит](docs/AUDIT.md)
- [Правила разработки](CONTRIBUTING.md)

## Публикация

При каждом push в ветку `main` GitHub Actions собирает приложение в `dist/`, проверяет production output и публикует только готовую сборку в GitHub Pages. Ветка `refactor/project-structure` используется для проверки архитектурных изменений и не разворачивается на production.
