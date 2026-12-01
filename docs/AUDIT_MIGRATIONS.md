# Аудит истории миграций

**Дата проверки:** 2026-12-01  
**Окружение:** production Supabase, project ref `jbqyndtrbqmvzghqihak`  
**Режим:** только чтение. Миграции не применялись, ledger и схема не изменялись.

## Результат сверки

Получены два независимых списка:

- Supabase migration ledger: **41 запись**.
- SQL-файлы в `supabase/migrations/` текущей ветки: **55 файлов**.

Из файлов репозитория:

- **41** имеют timestamp-имена формата `YYYYMMDDHHMMSS_description.sql`;
- **14** — старые файлы с короткой нумерацией (`001_...` — `011_...`), в том числе повторяющиеся номера.

Сопоставление по timestamp показывает:

- **10 записей ledger** не имеют файла с тем же timestamp в текущей ветке;
- **10 timestamp-файлов** текущей ветки отсутствуют в ledger по своему timestamp;
- короткие legacy-файлы нельзя однозначно сопоставить с записями ledger только по имени.

Это подтверждает несогласованность имён/версий между текущим каталогом миграций и production ledger. Из 10 записей ledger без файла с тем же timestamp: 3 имеют старые файлы-кандидаты без timestamp в имени, 7 имеют совпадающее имя с другим timestamp; все 8 ранее отсутствовавших файлов восстановлены в PR-ветке по точному SQL из production ledger. Из 10 timestamp-файлов ветки, отсутствующих в ledger по timestamp, 7 относятся к историческим кандидатам с отличающимся timestamp, а 3 — к подготовленным новым миграциям, которые не применялись. Подробная классификация приведена ниже. При этом часть записей можно сопоставить по имени, несмотря на разные timestamp: например, `card_frame_styles` ↔ `010_card_frame_styles.sql`, `community_freeze_and_report_actions` ↔ `20261129170000_community_freeze_and_report_actions.sql`, `add_profile_photo_urls` ↔ `20261129210000_profile_photo_urls.sql`, `add_humor_category` ↔ `20261129224500_add_humor_category.sql`, `support_ticket_read_markers` ↔ `20261130120000_support_ticket_read_markers.sql`, а также миграции carousel/slot trigger и owner verification с отличающимися timestamp. Эти совпадения по имени — только кандидаты на соответствие, а не доказательство идентичности SQL.

Само по себе расхождение **не доказывает**, что соответствующие SQL-изменения отсутствуют в production или что какие-либо миграции нужно повторно запускать.

## Примеры расхождений

### Запись есть в ledger, timestamp-файла нет

- `20261123100920` — `005_leaderboard_visits`
- `20261123101039` — `006_storage_limit_and_event_trigger_acl`
- `20261127190839` — `card_frame_styles`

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



## Классификация расхождений по каждой записи ledger

После сопоставления не только timestamp, но и нормализованного имени получаются три группы.

### Старые файлы без timestamp в имени

| Запись production ledger | Кандидат в текущей ветке | Дополнительное подтверждение |
|---|---|---|
| `20261123100920_005_leaderboard_visits` | `005_leaderboard_visits.sql` | В production есть `community_click_events`, `tx_click`, `tx_leaderboard` |
| `20261123101039_006_storage_limit_and_event_trigger_acl` | `006_storage_limit_and_event_trigger_acl.sql` | В production bucket `community-media` имеет лимит 8 MB и JPEG-only; `anon/authenticated` не имеют EXECUTE на `rls_auto_enable()` |
| `20261127190839_card_frame_styles` | `010_card_frame_styles.sql` | В production есть `card_theme`, `card_emoji`, `card_frame` и соответствующие CHECK |

### Имя файла совпадает, timestamp отличается

| Запись production ledger | Кандидат в текущей ветке | Дополнительное подтверждение |
|---|---|---|
| `20261129181055_community_freeze_and_report_actions` | `20261129170000_community_freeze_and_report_actions.sql` | В production статусный CHECK включает `frozen`; текущие freeze/restore/report RPC проверялись ранее |
| `20261129192625_add_profile_photo_urls` | `20261129210000_profile_photo_urls.sql` | В production есть `profiles.photo_url` |
| `20261129194618_add_humor_category` | `20261129224500_add_humor_category.sql` | В production есть категория со slug `humor` |
| `20261130090341_support_ticket_read_markers` | `20261130120000_support_ticket_read_markers.sql` | В production есть `user_read_at` и `staff_read_at` |
| `20261130142012_create_five_slot_promotion_carousel` | `20261130180000_create_five_slot_promotion_carousel.sql` | В production есть `slot_number` и slot CHECK |
| `20261130142206_secure_promotion_slot_trigger_search_path` | `20261130180500_secure_promotion_slot_trigger_search_path.sql` | Функция `assign_promotion_slot()` существует; её определение имеет заданный search_path |
| `20261130171511_20261130190000_add_community_owner_verification` | `20261130190000_add_community_owner_verification.sql` | В production есть `communities.owner_verified boolean` |

Это кандидаты, подтверждённые совпадением имени и текущими объектами схемы. Они **не доказывают**, что SQL в текущем файле полностью совпадает с SQL, применённым под версией ledger.

### Восемь исторических миграций, восстановленных из production ledger

Для всех восьми записей ниже исходный SQL получен read-only из `supabase_migrations.schema_migrations.statements[1]` в production. Это сохранённый SQL самой применённой миграции, а не реконструкция по текущей схеме. Восстановленные файлы добавлены в PR-ветку с исходными версиями и именами; в production ничего не запускалось.

| Версия ledger | Восстановленный файл | Содержание исходного SQL |
|---|---|---|
| `20261125225056` `permanent_admin_community_deletion` | `20261125225056_permanent_admin_community_deletion.sql` | Первоначальные `tx_admin_delete` (физическое удаление с каскадным удалением связанных данных) и `tx_admin_restore` (восстановление запрещено) |
| `20261127193145` `expand_community_card_colors` | `20261127193145_expand_community_card_colors.sql` | CHECK для списка тем карточек, включая расширенную палитру |
| `20261129161820` `admin_community_submission_without_moderation` | `20261129161820_admin_community_submission_without_moderation.sql` | `tx_submit_multi`: `master_admin/admin` получают `approved`, остальные — `pending` |
| `20261129171154` `create_community_reports` | `20261129171154_create_community_reports.sql` | Создание `community_reports`, индексы, уникальность одной pending-жалобы на пользователя и RLS |
| `20261129171810` `grant_service_role_community_reports` | `20261129171810_grant_service_role_community_reports.sql` | CRUD для `service_role`, права на sequence и reload схемы PostgREST |
| `20261129183111` `retain_admin_removed_communities` | `20261129183111_retain_admin_removed_communities.sql` | Поля admin action и RPC удаления/заморозки/восстановления/решения жалобы с сохранением записей |
| `20261129183132` `normalize_legacy_deleted_community_status` | `20261129183132_normalize_legacy_deleted_community_status.sql` | Нормализация строк с `deleted_at` к статусу `deleted` |
| `20261129183223` `backfill_frozen_community_admin_metadata` | `20261129183223_backfill_frozen_community_admin_metadata.sql` | Backfill даты, администратора и причины заморозки из `audit_log` |

Файлы сверяются с сохранёнными в ledger SQL-операторами; их наличие в Git не означает повторного применения. Отдельно остаётся проверить семь исторических кандидатов с отличающимися timestamp и три подготовленные новые миграции.

#### Дополнительные следы в Git (не эквивалент исходным ledger-миграциям)

Проверены патчи конкретных коммитов, а не только текущие имена файлов:

- Коммит `993ce73` добавил `20261129170000_community_freeze_and_report_actions.sql`. В нём есть первоначальная версия `tx_admin_delete_with_reason` с **физическим удалением**, а также `tx_resolve_report`, который при действии delete также удалял сообщество. Это функциональная предыстория админского удаления/обработки жалоб, но не доказывает, что данный файл соответствует ledger-записи `permanent_admin_community_deletion` от 25 ноября или записям создания/выдачи прав на `community_reports`.
- Коммит `bc4e80b` добавил `20261130055406_community_archive_restore_and_permanent_purge.sql`. В нём уже есть версия `tx_submit_multi`, автоматически выставляющая `approved` для `master_admin/admin`, и новые RPC архивирования/восстановления/окончательной очистки. Это подтверждает, что соответствующая логика присутствовала в Git не позднее этого коммита, но не восстанавливает отдельный исходный SQL для ledger-записи `admin_community_submission_without_moderation`.
- Коммит `f4daf79` добавил `20261130054133_allow_deleted_status_for_admin_removed_communities.sql`; он разрешает статус `deleted`. Это более поздний видимый след поддержки архива, но он не доказывает соответствие записи `normalize_legacy_deleted_community_status` от 29 ноября и не содержит доказательства выполнения backfill.
- Коммит `d387465` изменил `tx_resolve_report`: действие delete стало обратимым архивированием через `deleted_at`, с сохранением сообщества. Это объясняет эволюцию поведения жалоб, но не является исходником создания таблицы `community_reports` или её grants.
- Коммит `7559ea4` добавил `010_card_frame_styles.sql` с первоначальным набором тем карточек и рамок; коммит `885ba14` добавил `011_ornamental_card_frames.sql`, изменивший набор рамок. Это подтверждает историю оформления карточек, но не устанавливает точный SQL ledger-записи `expand_community_card_colors`: в этих двух патчах нет отдельного изменения палитры, соответствующего заявленному расширению.
- Коммит `28ed0fa` создал таблицу `community_edit_revisions`, а не `community_reports`; он не может служить источником для миграций создания жалоб или grants.
- Для расширения палитры найден более прямой функциональный след: коммит `3869a185` от 27 ноября называется `Allow expanded card theme colors`; затем `35abfbc` изменил allowlist `ALLOWED_CARD_THEMES` в `supabase/functions/api/index.ts` с 8 до 26 значений, включая новые градиенты. Это согласуется с назначением ledger-записи `expand_community_card_colors` и подтверждает эволюцию палитры в приложении/API. Однако diff коммита `3869a185` недоступен в полученном Git-ответе, а найденный `35abfbc` меняет API allowlist, не SQL CHECK. Поэтому точный исходный SQL ledger-миграции всё ещё не установлен.
- Коммит `5aa1faf` от 29 ноября содержит явный кодовый след прежнего soft-delete через `deleted_at`: обработчик `admin_list` получал старые удалённые записи через `tx_admin_communities(p_deleted=true)` и очищал их физически при открытии панели. Коммит `66130616` от 30 ноября изменил текущую операцию удаления на архивирование с сохранением медиа и добавил отдельное окончательное удаление. Это подтверждает последовательность эволюции поведения и делает связь с `retain_admin_removed_communities` правдоподобной, но не устанавливает исходный SQL и не доказывает, что именно соответствующая ledger-запись создала первоначальный soft-delete.

Итого: исходный SQL всех восьми записей теперь восстановлен из production ledger и добавлен в PR под точными версиями. Git-коммиты описывают последующую эволюцию этих функций, но не подменяют сохранённые исходные операторы. Не переименовывать поздние миграции под старые версии и не изменять восстановленные файлы косметически.



### Новые SQL-файлы ветки, которых пока нет в production ledger

Следующие три файла текущей ветки — подготовленные изменения, а не подтверждённые production-миграции:

- `20261201090000_align_profile_roles.sql`
- `20261201090100_revoke_excess_community_report_privileges.sql`
- `20261201110000_harden_tx_categories.sql`

Их отсутствие в ledger ожидаемо для ещё не применённых изменений. Не применять их до завершения общей сверки и отдельного согласования выпуска.

### Версии, которые Git подтверждает как исправленные

Три отдельных исправления имени/версии подтверждены историей коммитов:

- `track_bot_connected_chats`: удалён дубликат `20261130073100_...`, затем добавлен файл с ledger-версией `20261130043435_...`.
- `add_temporary_admin_banner_replacement`: удалён ошибочный `20261130170000_...`, затем добавлен файл с ledger-версией `20261130154900_...`.
- `order_promotion_slots_for_admin_banner`: удалён ошибочный `20261130160000_...`; текущий файл использует ledger-версию `20261130160101_...`.


## Проверка фактических объектов production

Дополнительно выполнена read-only проверка `information_schema`, `pg_constraint`, `pg_proc` и наличия отдельных таблиц. Она подтверждает, что эффекты многих миграций присутствуют в production, даже если имя файла в текущем каталоге не совпадает с версией ledger.

| Область | Что подтверждено в production | Что это доказывает |
|---|---|---|
| Оформление карточек | `communities.card_frame`, `card_theme`, `card_emoji`; ограничения для рамок и расширенной палитры тем | Миграции оформления/расширения палитры оставили свои объекты в схеме. Это не доказывает идентичность текущего SQL историческому SQL |
| Фото профилей | `profiles.photo_url` | Колонка фото профиля существует |
| Подтверждение владельца | `communities.owner_verified boolean NOT NULL DEFAULT false` | Подтверждён именно boolean-флаг; колонок `owner_verified_at/by` в таблице нет |
| Архив сообществ | `communities.deleted_at`, `admin_action_at`, `admin_action_by`, `admin_action_reason`; статусный CHECK включает `frozen` и `deleted` | Текущая схема поддерживает архивирование и фиксацию админского действия; сейчас в production нет строк со статусом `frozen/deleted`, поэтому фактический backfill старых записей проверить нельзя |
| Жалобы | Таблица `community_reports` и её status CHECK существуют; RLS включён; у `service_role` есть CRUD, у `anon/authenticated` CRUD нет (у них остаются только REFERENCES/TRIGGER/TRUNCATE) | Таблица и ожидаемая серверная модель доступа присутствуют; исторический grant SQL всё равно не восстановлен |
| Техподдержка | `support_tickets.user_read_at`, `staff_read_at` | Колонки маркеров прочтения присутствуют |
| Telegram-подключения | Таблица `bot_connected_chats` существует | Таблица подключённых чатов присутствует |
| Платные размещения | `promotions.slot_number`, `allow_paid_replacement`, `preempted_by_promotion_id`, `return_slot_number`, `preempted_at`; ограничения слотов/статусов; функция `assign_promotion_slot()` | Схема слотов и временного замещения существует |
| Автоматическое одобрение админских добавлений | Функция `tx_submit_multi` содержит проверку ролей `master_admin/admin` и выставляет `approved` | Соответствующая бизнес-логика присутствует в текущем определении функции |
| Категория «Юмор» | В `categories` существует slug `humor` | Категория присутствует |

### Подтверждённые историей Git исправления неверных timestamp

- `bot_connected_chats`: коммит `664b53d` удалил файл `20261130073100_track_bot_connected_chats.sql` как дубликат; коммит `d06b557` добавил `20261130043435_track_bot_connected_chats.sql`, совпадающий с версией ledger.
- Временное замещение рекламного баннера: коммит `3992138` удалил неверно датированный `20261130170000_add_temporary_admin_banner_replacement.sql`; коммит `44a7621` добавил файл с версией `20261130154900`.
- Порядок слотов баннеров: коммит `c0ce24a` удалил `20261130160000_order_promotion_slots_for_admin_banner.sql`; в текущем дереве находится файл `20261130160101_order_promotion_slots_for_admin_banner.sql`, совпадающий с версией ledger.

Это уже не просто предположение о часовом поясе: история Git прямо подтверждает исправление конкретных имён/версий. При этом для других несовпадений требуется отдельная проверка.

### Что ещё не доказано

Проверка данных показала, что сейчас нет строк `frozen` или `deleted`; поэтому нулевое число строк с отсутствующими admin metadata не подтверждает корректность исторического backfill — проверять его пока не на чем.

Наличие объекта в production подтверждает текущее состояние схемы, но не отвечает на вопросы:

- какой именно SQL-файл создал или изменил объект;
- совпадал ли применённый SQL с текущим файлом побайтно/семантически;
- были ли изменения выполнены миграцией, вручную через SQL Editor или более поздней миграцией;
- безопасно ли восстанавливать отсутствующий исторический файл.

Поэтому статус reconciliation остаётся **заблокировано до полного сопоставления**. Новые SQL-миграции не запускать.

## Что нужно сделать для безопасного восстановления истории

1. Сверить SQL всех 41 ledger-записей с файлами ветки, включая семь исторических кандидатов с отличающимися timestamp; для восстановленных восьми файлов использовать точное сравнение с `statements[1]`.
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

**Статус: reconciliation частично восстановлен, выпуск по-прежнему заблокирован.** Восемь отсутствовавших исторических файлов восстановлены из сохранённого SQL production ledger. Остаются семь кандидатов с несовпадающими timestamp и три подготовленные миграции, отсутствующие в production ledger. Следующий этап — точное сравнение исходного SQL ledger с текущими файлами и проверка семантических расхождений. До завершения этой работы новые SQL-миграции не применять.
