# Аудит истории миграций

**Дата проверки:** 2026-12-01  
**Окружение:** production Supabase, project ref `jbqyndtrbqmvzghqihak`  
**Режим:** только чтение. Миграции не применялись, ledger и схема не изменялись.

## Результат сверки

Получены два независимых списка:

- Supabase migration ledger: **41 запись**.
- SQL-файлы в `supabase/migrations/` текущей ветки: **55 файлов**.

Из файлов репозитория:

- **44** имеют timestamp-имена формата `YYYYMMDDHHMMSS_description.sql` (41 совпадает с production ledger и 3 являются подготовленными изменениями);
- **11** — старые файлы с короткой нумерацией (`001_...` — `011_...`), в том числе повторяющиеся номера.

Сверка по полным исходным SQL из `supabase_migrations.schema_migrations.statements[1]` завершена: **41 из 41 ledger-записей имеют файл с точной версией и полностью совпадающим содержимым**. Для семи исторических файлов с неправильными timestamp и трёх legacy-файлов без timestamp были созданы/переименованы корректные файлы; восемь отсутствовавших файлов восстановлены из сохранённого SQL ledger. В каталоге осталось 11 коротко пронумерованных legacy-файлов — их нельзя считать дополнительными production-миграциями только по наличию в Git. Три новых timestamp-файла не входят в production ledger и остаются подготовленными изменениями. Само наличие файла не означает, что его следует применять повторно.

Само по себе расхождение **не доказывает**, что соответствующие SQL-изменения отсутствуют в production или что какие-либо миграции нужно повторно запускать.

## Итог точного сравнения

Сравнение выполнено для каждой из 41 версий: SQL из production ledger сопоставлялся с файлом `supabase/migrations/{version}_{name}.sql` без нормализации пробелов, регистра или комментариев. **Результат — 41/41 точное совпадение.** Таким образом, восстановлена не только структура имён, но и исходное содержимое применённых миграций.

## Исправленные имена и версии файлов

В ходе сверки устранены все десять расхождений, при которых production ledger не имел файла с тем же timestamp:

**Три файла, ранее имевшие только короткую legacy-нумерацию:**
- `20261123100920_005_leaderboard_visits.sql`
- `20261123101039_006_storage_limit_and_event_trigger_acl.sql`
- `20261127190839_card_frame_styles.sql`

**Семь файлов, ранее имевших неверный timestamp:**
- `20261129181055_community_freeze_and_report_actions.sql`
- `20261129192625_add_profile_photo_urls.sql`
- `20261129194618_add_humor_category.sql`
- `20261130090341_support_ticket_read_markers.sql`
- `20261130142012_create_five_slot_promotion_carousel.sql`
- `20261130142206_secure_promotion_slot_trigger_search_path.sql`
- `20261130171511_20261130190000_add_community_owner_verification.sql`

Каждый из этих файлов теперь содержит SQL соответствующей версии ledger. Три старых файла и семь файлов с неправильными timestamp удалены из каталога под прежними именами; их исторические исправления видны в Git.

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

Все 41 файла совпадают с сохранёнными в ledger SQL-операторами без нормализации. Их наличие в Git не означает повторного применения. Отдельно остаётся оценить три подготовленные новые миграции и 11 legacy-файлов с короткой нумерацией.

#### Дополнительные следы в Git (не эквивалент исходным ledger-миграциям)

Проверены патчи конкретных коммитов, а не только текущие имена файлов:

- Коммит `993ce73` добавил `20261129170000_community_freeze_and_report_actions.sql`. В нём есть первоначальная версия `tx_admin_delete_with_reason` с **физическим удалением**, а также `tx_resolve_report`, который при действии delete также удалял сообщество. Это функциональная предыстория админского удаления/обработки жалоб, но не доказывает, что данный файл соответствует ledger-записи `permanent_admin_community_deletion` от 25 ноября или записям создания/выдачи прав на `community_reports`.
- Коммит `bc4e80b` добавил `20261130055406_community_archive_restore_and_permanent_purge.sql`. В нём уже есть версия `tx_submit_multi`, автоматически выставляющая `approved` для `master_admin/admin`, и новые RPC архивирования/восстановления/окончательной очистки. Это подтверждает, что соответствующая логика присутствовала в Git не позднее этого коммита, но не восстанавливает отдельный исходный SQL для ledger-записи `admin_community_submission_without_moderation`.
- Коммит `f4daf79` добавил `20261130054133_allow_deleted_status_for_admin_removed_communities.sql`; он разрешает статус `deleted`. Это более поздний видимый след поддержки архива, но он не доказывает соответствие записи `normalize_legacy_deleted_community_status` от 29 ноября и не содержит доказательства выполнения backfill.
- Коммит `d387465` изменил `tx_resolve_report`: действие delete стало обратимым архивированием через `deleted_at`, с сохранением сообщества. Это объясняет эволюцию поведения жалоб, но не является исходником создания таблицы `community_reports` или её grants.
- Коммит `7559ea4` добавил `010_card_frame_styles.sql` с первоначальным набором тем карточек и рамок; коммит `885ba14` добавил `011_ornamental_card_frames.sql`, изменивший набор рамок. Это подтверждает историю оформления карточек, но не устанавливает точный SQL ledger-записи `expand_community_card_colors`: в этих двух патчах нет отдельного изменения палитры, соответствующего заявленному расширению.
- Коммит `28ed0fa` создал таблицу `community_edit_revisions`, а не `community_reports`; он не может служить источником для миграций создания жалоб или grants.
- Для расширения палитры найден функциональный след: коммит `3869a185` от 27 ноября называется `Allow expanded card theme colors`; затем `35abfbc` изменил allowlist `ALLOWED_CARD_THEMES` в `supabase/functions/api/index.ts` с 8 до 26 значений, включая новые градиенты. Это объясняет эволюцию палитры в приложении/API. Точный SQL миграции при этом подтверждён отдельно: файл `20261127193145_expand_community_card_colors.sql` полностью совпадает с сохранённым SQL ledger.
- Коммит `5aa1faf` от 29 ноября содержит явный кодовый след прежнего soft-delete через `deleted_at`: обработчик `admin_list` получал старые удалённые записи через `tx_admin_communities(p_deleted=true)` и очищал их физически при открытии панели. Коммит `66130616` от 30 ноября изменил текущую операцию удаления на архивирование с сохранением медиа и добавил отдельное окончательное удаление. Это подтверждает последовательность эволюции поведения и делает связь с `retain_admin_removed_communities` правдоподобной, но не устанавливает исходный SQL и не доказывает, что именно соответствующая ledger-запись создала первоначальный soft-delete.

Итого: восемь отсутствовавших файлов восстановлены из production ledger, а ещё десять файлов получили точные имена/версии ledger. Полная проверка подтвердила 41/41 точных совпадений. Git-коммиты описывают последующую эволюцию функций; исходным источником применённых SQL служит сохранённый ledger.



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


## Review трёх подготовленных миграций

Три файла без production ledger дополнительно проверены по текущему состоянию production read-only. Это review кода и предпосылок, а не разрешение на применение.

| Файл | Что меняет | Проверка production и оценка |
|---|---|---|
| `20261201090000_align_profile_roles.sql` | Сужает `profiles_role_check` до `user/moderator/admin/master_admin` и исключает `analyst` из `tx_is_staff` | Production PostgreSQL **17.11**; роли сейчас: 21 `user`, 1 `moderator`, 1 `admin`, 1 `master_admin`; профилей с иными ролями — **0**. Защитный DO-блок миграции сейчас проходит по данным. Это соответствует фактическим ролям приложения, но меняет семантику staff-функции и требует отдельного согласования |
| `20261201090100_revoke_excess_community_report_privileges.sql` | Отзывает у `anon/authenticated` привилегии `TRUNCATE/REFERENCES/TRIGGER/MAINTAIN` на `community_reports` и убирает их из default privileges роли `postgres` | Read-only проверка подтвердила, что эти четыре привилегии сейчас есть у обеих API-ролей; `MAINTAIN` поддерживается используемым PostgreSQL 17.11. CRUD у этих ролей отсутствует, у `service_role` он сохранён. Миграция адресует подтверждённые лишние права |
| `20261201110000_harden_tx_categories.sql` | Квалифицирует таблицы схемой `public`, задаёт пустой `search_path` для SECURITY DEFINER и исключает `deleted_at is not null` из подсчёта сообществ | Текущая production-функция использует `search_path = public, pg_temp` и не фильтрует `deleted_at`, в отличие от видимого каталога. Миграция приводит подсчёт категорий к той же логике и закрепляет безопасное разрешение имён |

**Итог review:** у всех трёх миграций есть конкретное основание в текущей production-схеме. Ни одна не запускалась; точка принятия решения об их применении остаётся отдельной от завершённой сверки 41 исторической миграции.

## Одиннадцать legacy-файлов без версии production ledger

Эти файлы остались в каталоге с короткой нумерацией. Для них нет отдельной версии в production ledger по их имени; Git показывает, что это исторические SQL-скрипты, созданные в период 13–27 ноября. Их наличие в репозитории само по себе не доказывает, что каждый скрипт был применён в production. Ни один из них не запускался в рамках этой сверки.

| Файл | Назначение по содержимому и истории Git | Важное замечание |
|---|---|---|
| `001_init.sql` | Начальная схема профилей, категорий, сообществ, голосов, избранного, уведомлений и аудита; создан 13 ноября | Базовый bootstrap-скрипт. Не запускать поверх действующей БД как способ «синхронизации» |
| `002_repair.sql` | Аддитивное восстановление колонок/индексов и основных RPC; создан 17 ноября | Содержит определения функций и изменение схемы; требуется отдельное сравнение с текущей схемой |
| `003_moderation_queue_details.sql` | Детализация данных очереди модерации; добавлен 22 ноября | Перезаписывает `tx_queue` |
| `004_home_discovery_sort.sql` | Изменение сортировки каталога и главной страницы; добавлен 22 ноября | Перезаписывает `tx_catalog` |
| `006_multi_categories.sql` | Добавление `category_ids`, backfill из `category_id`, обновление submit/catalog/categories/queue RPC; добавлен 25 ноября | Содержит backfill и несколько замен RPC |
| `007_add_personal_blog_category.sql` | Добавление категории «Личный блог»; добавлен 25 ноября | Использует upsert и может обновить существующую запись категории |
| `007_custom_community_cards.sql` | Добавление тем/эмодзи карточек и обновление `tx_catalog`; добавлен 24 ноября | Содержит `DROP FUNCTION IF EXISTS tx_catalog(...)` перед пересозданием функции |
| `008_community_analytics.sql` | Создание RPC статистики сообщества; добавлен 27 ноября | Добавляет/заменяет функцию и ACL |
| `008_unlimited_submissions.sql` | Удаление дневного лимита отправки заявок через замену `tx_submit_multi`; добавлен 26 ноября | Перезаписывает RPC и ACL |
| `009_remove_test_listings.sql` | Удаление сообществ с названиями, соответствующими регулярному выражению `^тест([[:space:]]+[0-9]+)?$`; добавлен 26 ноября | **Деструктивный DELETE** из `communities`; нельзя запускать повторно без отдельного подтверждения целевых записей |
| `011_ornamental_card_frames.sql` | Изменение CHECK рамок карточек и нормализация неподдерживаемых значений к `none`; добавлен 27 ноября | Меняет constraint и обновляет существующие строки |

Read-only проверка production дополнительно подтвердила наличие эффектов ряда этих скриптов: базовые таблицы `profiles/categories/communities/votes/favorites/notifications/settings/audit_log`; функции `tx_vote`, `tx_unvote`, `tx_fav`, `tx_queue`, `tx_catalog`, `tx_submit_multi`, `tx_community_stats`; колонка `communities.category_ids`, поля `card_theme/card_emoji/card_frame`, категория `personal-blog` и CHECK рамок `none/claws/thorns/chain/royal`. Это подтверждает наличие соответствующих объектов и поведения в текущей БД, но не устанавливает, каким именно способом и каким файлом они были созданы.

По условию из `009_remove_test_listings.sql` в production сейчас **0** сообществ с названиями, совпадающими с его регулярным выражением. Это не доказывает, что DELETE выполнялся: таких записей могло не быть изначально. Для `011_ornamental_card_frames.sql` текущий CHECK совпадает с набором из файла, но это также не доказывает, что конкретный UPDATE нормализации когда-либо затрагивал строки.

У этих файлов есть Git-история с содержательными коммитами (например, `Create 001_init.sql`, `Update 002_repair.sql`, `Add support for selecting multiple community categories`, `Remove old test listings from catalog`, `Allow ornamental card frame designs`). Но Git-история не является доказательством применения в production, а отсутствие отдельной строки ledger не доказывает, что SQL не запускался вручную или через другой механизм.

**Вывод:** эти 11 файлов не входят в набор 41 точно сверенного production migration-файла. До установления их фактического статуса считать их архивными/историческими источниками, а не очередью к запуску. Особенно не запускать `009_remove_test_listings.sql` автоматически.

## Проверка фактических объектов production

Дополнительно выполнена read-only проверка `information_schema`, `pg_constraint`, `pg_proc` и наличия отдельных таблиц. Она подтверждает, что эффекты многих миграций присутствуют в production, даже если имя файла в текущем каталоге не совпадает с версией ledger.

| Область | Что подтверждено в production | Что это доказывает |
|---|---|---|
| Оформление карточек | `communities.card_frame`, `card_theme`, `card_emoji`; ограничения для рамок и расширенной палитры тем | Миграции оформления/расширения палитры оставили свои объекты в схеме. Это не доказывает идентичность текущего SQL историческому SQL |
| Фото профилей | `profiles.photo_url` | Колонка фото профиля существует |
| Подтверждение владельца | `communities.owner_verified boolean NOT NULL DEFAULT false` | Подтверждён именно boolean-флаг; колонок `owner_verified_at/by` в таблице нет |
| Архив сообществ | `communities.deleted_at`, `admin_action_at`, `admin_action_by`, `admin_action_reason`; статусный CHECK включает `frozen` и `deleted` | Текущая схема поддерживает архивирование и фиксацию админского действия; сейчас в production нет строк со статусом `frozen/deleted`, поэтому фактический backfill старых записей проверить нельзя |
| Жалобы | Таблица `community_reports` и её status CHECK существуют; RLS включён; у `service_role` есть CRUD, у `anon/authenticated` CRUD нет (у них остаются только REFERENCES/TRIGGER/TRUNCATE) | Таблица и модель доступа подтверждаются production; исходные SQL создания таблицы и grants также восстановлены и совпадают с ledger |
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

Файловая сверка migration ledger завершена: **41/41 точных совпадений**. Однако выпуск SQL-изменений остаётся заблокированным до отдельной оценки трёх подготовленных миграций, 11 legacy-файлов и их безопасного места в дальнейшем процессе миграций. Новые SQL-миграции не запускать автоматически.

## Что нужно сделать для безопасного восстановления истории

1. Зафиксировать завершённую сверку 41/41: все timestamp-файлы с версиями из production ledger совпадают с `statements[1]` точно.
2. Отдельно классифицировать 11 legacy-файлов с короткой нумерацией: выяснить их роль в истории репозитория и исключить случайный повторный запуск.
3. Проверить три подготовленные миграции (`align_profile_roles`, `revoke_excess_community_report_privileges`, `harden_tx_categories`) на актуальность, безопасность и порядок относительно production schema.
4. Только после отдельного review подготовить согласованный план будущих SQL-изменений. Не переписывать ledger вручную и не запускать старые миграции повторно.

## Запреты до завершения сверки

- Не применять файлы из `supabase/migrations/` автоматически по порядку.
- Не считать отсутствие timestamp в ledger доказательством, что SQL не применялся.
- Не считать наличие записи ledger доказательством, что текущий одноимённый файл совпадает с реально применённым SQL.
- Не переименовывать исторические миграции и не редактировать уже применённые SQL-файлы ради косметического совпадения.
- Не менять production schema, migration ledger, ACL или RPC в рамках этой сверки.

## Текущий вывод

**Статус: сверка production ledger и файлов завершена — 41/41 точных совпадений.** Восемь исторических файлов восстановлены, семь неверно датированных файлов и три legacy-файла приведены к версиям ledger. В каталоге остаются 11 коротко пронумерованных legacy-файлов и три подготовленные новые миграции, не применённые в production. Это не даёт разрешения на автоматический запуск SQL: сначала отдельно проверить назначение legacy-файлов и выполнить review трёх новых миграций. Production schema и ledger в ходе работы не изменялись.


## Повторная сверка production migration ledger — 5 декабря 2026

Предыдущая цифра 41/41 относилась к более раннему снимку и больше не описывает текущий production. В актуальном `supabase_migrations.schema_migrations` находится **66 записей**, последняя версия — `20261204193411`.

### Восстановлены точные исторические файлы

Сверены и восстановлены по `statements[1]` production ledger точные версии/SQL последних 25 записей:
- `20261202084151_align_profile_roles`
- `20261202084154_revoke_excess_community_report_privileges`
- `20261202084158_harden_tx_categories`
- `20261202084205_durable_promotion_payment_ledger`
- `20261202084208_serialize_favorite_toggles`
- `20261202084211_guard_moderation_pending_status`
- `20261202084214_atomic_support_workflows`
- `20261202084217_atomic_staff_role_changes`
- `20261202084222_lock_staff_authorization_admin_actions`
- `20261202084229_lock_submission_role_check`
- `20261202084232_atomic_owner_verification`
- `20261202084236_atomic_admin_community_edit`
- `20261202084239_atomic_community_edit_submission_report`
- `20261202084243_atomic_community_submission`
- `20261202084246_serialize_vote_lifecycle_with_community_status`
- `20261202084249_audit_admin_promotion_removal`
- `20261202084252_serialize_favorite_lifecycle`
- `20261204060204_add_telegram_bot_kind`
- `20261204060509_allow_bot_type_in_community_edits`
- `20261204060825_validate_bot_username_on_submission`
- `20261204090231_add_bot_categories`
- `20261204092147_leaderboard_separate_bots_communities`
- `20261204165147_master_admin_rate_limit_exemption`
- `20261204183611_create_improvement_suggestions`
- `20261204193411_category_subscriptions`

Старые branch-файлы с альтернативными timestamp удалены; для версий с отличавшимися комментариями/форматированием восстановлен SQL ровно из production ledger. Для `20261202084208_serialize_favorite_toggles` восстановлена именно production-версия с блокировкой профиля и проверкой banned-состояния.

### Оставшийся migration drift и forward-only изменения

- `20261204165000_restore_api_rate_limit_contract.sql` — недостающая базовая миграция, намеренно расположена перед уже записанной production-версией `20261204165147`. Сами объекты rate-limit в production существуют; migration ledger не содержит `20261204165000`. На production потребуется отдельная проверка `migration repair`/порядка применения; ничего не запускать вслепую.
- `20261204082900_add_telegram_bot_kind.sql` и `20261204113000_add_bot_stars_category.sql` — новые branch-only изменения, их timestamp предшествует текущему production head `20261204193411`; они должны получить новые CLI-generated timestamps после production head.
- `20261205010000_allow_bot_type_in_admin_community_edits.sql` уже расположен после production head.
- Durable payment ledger — историческая production-миграция восстановлена как `20261202084205`. RLS и освобождение слота при возврате вынесены в отдельный forward-only patch; для него также нужен новый CLI-generated timestamp после production head.

Для создания трёх forward-only миграций добавлены временные файлы `.github/workflows/_temp-migration-bootstrap.yml` и `supabase/patches/harden_telegram_stars_payment_ledger.sql`. Workflow использует Supabase CLI 3.5.0, генерирует имена файлов и переносит SQL в репозиторий, затем запускает build, unit tests, Deno type-check, полный `supabase db reset --local` и pgTAP на эфемерной локальной Supabase в GitHub Actions. К удалённому Supabase он не подключается, production не меняет и функции не деплоит. GitHub connector не предоставляет ручной workflow-dispatch, поэтому workflow ожидает ручного запуска из GitHub Actions. После успешного выполнения временный workflow и patch-файл будут удалены.
