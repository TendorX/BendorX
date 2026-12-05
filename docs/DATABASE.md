# База данных и Supabase

## Компоненты

Supabase предоставляет PostgreSQL, Edge Functions, Storage и Secrets. База хранит данные приложения и SQL-бизнес-логику; Edge Functions обслуживают серверные сценарии; Storage хранит изображения и медиа.

## Где искать

- SQL-миграции: supabase/migrations/.
- RPC-вызовы: supabase/functions/api/index.ts и доменные handlers.
- REST-вызовы webhook: supabase/functions/_shared/supabase-rest.ts.
- Storage API: supabase/functions/api/handlers/storage.ts.\n- Подписки на категории: `category_subscriptions` и RPC `tx_save_category_subscriptions`.\n- Предложения пользователей: `improvement_suggestions`.
- Клиентская конфигурация: src/services/supabase/client.js.

В актуальной модульной версии типы публикаций включают `channel`, `group`, `supergroup` и `bot`. Для ботов отдельно фильтруются категории с slug `bot-*` и используется параметр типа в каталоге и рейтинге.\n\n## Как проследить операцию

UI component → feature hook/action → useApiClient → api/index.ts → handler → Supabase RPC/table → response.

Для Telegram updates: bot-webhook/index.ts → chats.ts или payments.ts → Supabase REST/Database.

## Важное правило миграций

Файл в supabase/migrations/ сам по себе не доказывает, что миграция применена к production. В ходе аудита обнаружено расхождение между набором файлов и production migration ledger.

Перед новой миграцией:
1. Проверяйте фактическую таблицу supabase_migrations.schema_migrations в целевом проекте.
2. Сверяйте SQL с реальной схемой, функциями, триггерами и ограничениями.
3. Не переименовывайте и не переписывайте применённые миграции.
4. Не запускайте production миграцию только потому, что файл есть в Git.
5. Сначала проверяйте изменение на отдельной среде и получайте явное согласование.

## Безопасность БД

При изменении SQL проверяйте EXECUTE grants, table grants, RLS policies, Storage policies и search_path функций SECURITY DEFINER. Проверяйте не только тело функции, но и то, кто имеет право её вызвать.

Полная карта таблиц, RPC и потоков: [TECHNICAL_MAP.md](TECHNICAL_MAP.md).\n\nProduction диагностику выполняйте read-only, если пользователь явно не согласовал отдельное изменение. Не помещайте project secrets в документацию или клиентский код.
