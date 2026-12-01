# Аудит истории миграций

**Дата проверки:** 2026-12-01  
**Окружение:** production Supabase, project ref `jbqyndtrbqmvzghqihak`  
**Режим:** только чтение. Миграции не применялись, ledger и схема не изменялись.

## Результат сверки

Получены два независимых списка:

- Supabase migration ledger: **41 запись**.
- SQL-файлы в `supabase/migrations/` текущей ветки: **47 файлов**.

Из файлов репозитория:

- **33** имеют timestamp-имена формата `YYYYMMDDHHMMSS_description.sql`;
- **14** — старые файлы с короткой нумерацией (`001_...` — `011_...`), в том числе повторяющиеся номера.

Сопоставление по timestamp показывает:

- **18 записей ledger** не имеют файла с тем же timestamp в текущей ветке;
- **10 timestamp-файлов** текущей ветки отсутствуют в ledger по своему timestamp;
- короткие legacy-файлы нельзя однозначно сопоставить с записями ledger только по имени.

Это подтверждает несогласованность имён/версий между текущим каталогом миграций и production ledger. При этом часть записей можно сопоставить по имени, несмотря на разные timestamp: например, `card_frame_styles` ↔ `010_card_frame_styles.sql`, `community_freeze_and_report_actions` ↔ `20261129170000_community_freeze_and_report_actions.sql`, `add_profile_photo_urls` ↔ `20261129210000_profile_photo_urls.sql`, `add_humor_category` ↔ `20261129224500_add_humor_category.sql`, `support_ticket_read_markers` ↔ `20261130120000_support_ticket_read_markers.sql`, а также миграции carousel/slot trigger и owner verification с отличающимися timestamp. Эти совпадения по имени — только кандидаты на соответствие, а не доказательство идентичности SQL.

Само по себе расхождение **не доказывает**, что соответствующие SQL-изменения отсутствуют в production или что какие-либо миграции нужно повторно запускать.

## Примеры расхождений

### Запись есть в ledger, timestamp-файла нет

- `20261123100920` — `005_leaderboard_visits`
- `20261123101039` — `006_storage_limit_and_event_trigger_acl`
- `20261125225056` — `permanent_admin_community_deletion`
- `20261127190839` — `card_frame_styles`
- `20261127193145` — `expand_community_card_colors`
- `20261129161820` — `admin_community_submission_without_moderation`
- `20261129171154` — `create_community_reports`
- `20261129171810` — `grant_service_role_community_reports`
- `20261129183132` — `normalize_legacy_deleted_community_status`
- `20261129183223` — `backfill_frozen_community_admin_metadata`

### Timestamp-файл есть в ветке, записи с таким timestamp нет в ledger

- `20261129170000_community_freeze_and_report_actions.sql`
- `20261129210000_profile_photo_urls.sql`
- `20261129224500_add_humor_category.sql`
- `20261130120000_support_ticket_read_markers.sql`
- `20261130180000_create_five_slot_promotion_carousel.sql`
- `20261130180500_secure_promotion_slot_trigger_search_path.sql`
- `20261130190000_add_community_owner_verification.sql`
- `20261201090000_align_profile_roles.sql`
- `20261201090100_revoke_excess_community_report_privileges.sql`
- `20261201110000_harden_tx_categories.sql`

Часть расхождений похожа на переименование/перенос timestamp или разбиение/объединение исторических SQL-файлов. Это только гипотеза до сопоставления содержимого и фактических объектов БД.

## Что нужно сделать для безопасного восстановления истории

1. Для каждой записи ledger получить исходный SQL из Git-истории или другого достоверного источника и установить соответствующий файл/изменение.
2. Для каждого файла без ledger-записи определить, применялся ли его SQL в production, сравнив конкретные таблицы, колонки, индексы, constraints, triggers, policies и определения функций.
3. Сопоставить итоговую production-схему с миграциями и документировать подтверждённые эквивалентности, пропуски и изменения, выполненные вручную.
4. Только после этого подготовить согласованный baseline/repair-план. Не переписывать ledger вручную и не запускать старые миграции повторно без доказанной необходимости и отдельного плана восстановления.

## Запреты до завершения сверки

- Не применять файлы из `supabase/migrations/` автоматически по порядку.
- Не считать отсутствие timestamp в ledger доказательством, что SQL не применялся.
- Не считать наличие записи ledger доказательством, что текущий одноимённый файл совпадает с реально применённым SQL.
- Не переименовывать исторические миграции и не редактировать уже применённые SQL-файлы ради косметического совпадения.
- Не менять production schema, migration ledger, ACL или RPC в рамках этой сверки.

## Текущий вывод

**Статус: заблокировано до reconciliation.** Получен и зафиксирован точный список расхождений по именам и timestamp. Следующий этап — восстановить происхождение старых версий и сопоставить их с фактической схемой. До этого любые новые SQL-изменения, которые требуют production-миграции, остаются отложенными.
