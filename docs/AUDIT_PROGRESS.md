# Bendor-X — журнал полного аудита и рефакторинга

Обновлено: 6 декабря 2026

## Рабочая база

- Репозиторий: `TendorX/BendorX`
- Production-ветка: `main`; HEAD на 6 декабря 2026: `a6438bf3d46091d5ffebdbf5b79c8ca988db5434`
- Текущая проверяемая ветка: `fix/refactor-stability`; последний проверенный code HEAD с восстановленным снежным overlay: `09594332f72eb6da92ba76ca5ef08f6ffccabbe4`; полный CI run `47656495997` завершился success. Последующие изменения затрагивали только документацию.
- Сравнение `main...fix/refactor-stability` на текущем doc HEAD: diverged, 1310 commits ahead и 198 behind (сверка 6 декабря 2026). Это не кандидат на обычный merge; переносить результаты следует выборочно на свежую базу `main` после отдельного плана.
- PR #6 — отдельный draft из `refactor/project-structure` в `main`; он не является PR текущей рабочей ветки.
- Последний завершённый полный CI: run `47658092709` для HEAD `f077dc2335c493b4f11006ab8ea2f5641c885719`, conclusion `success`; включает проверку исправления bigint cursor и все build/unit/Deno/local Supabase migrations/database regression/build output steps. Предыдущий полный CI `47656495997` для code HEAD `09594332f72eb6da92ba76ca5ef08f6ffccabbe4` также завершился success и включал восстановленный снежный overlay.

Работа продолжается только в `fix/refactor-stability`. `main`, production deployment, production database и Telegram webhook не изменяются без отдельного разрешения.

## Сверка предыдущих этапов — 6 декабря 2026

Эта секция добавлена после восстановления контекста между чатами. Она имеет приоритет над устаревшими промежуточными указаниями ниже, если они противоречат зафиксированным результатам.

### История веток и PR

- PR #3 «Рефакторинг архитектуры Bendor-X — этап 1» относится к ветке `refactor/project-structure`. GitHub помечает PR как merged (merge commit `b6017a9d621d1ccf646574c324d022a2792d29be`), однако его описание и последующая история указывают, что текущая `main` не содержит этот merge commit. Поэтому нельзя считать, что результат PR #3 уже безопасно интегрирован в актуальную `main`.
- PR #6 «Перенос проверенного рефакторинга Bendor-X в актуальную main» — отдельный draft, не merged. Он предлагает повторную синхронизацию той же ветки `refactor/project-structure` с более новой `main`; PR содержит 843 коммита и 263 изменённых файла. Это большой перенос, а не завершённое слияние.
- Текущая рабочая ветка аудита — `fix/refactor-stability`. Она отдельная от ветки PR #3/#6. Не объединять ветки целиком и не считать PR #6 текущей рабочей веткой.
- Сверка выполняется выборочно: результаты и исправления переносятся только после анализа конкретного diff относительно актуальной `main`. Никаких merge/rebase/deploy без отдельного разрешения пользователя.

### Сверка области жалоб и модерации

- **AUDIT-012 — атомарность решения по жалобе и in-app уведомления:** это уже выполненная предыдущая работа от 2 декабря, а не открытая задача на повторное исправление. Добавлена атомарная запись уведомления внутрь `tx_resolve_report`, отдельная вставка удалена из API handler, добавлен pgTAP тест на rollback/commit. Runtime-тест выявил и помог исправить обращение к отсутствовавшему в tracked schema столбцу `review_comment`; SQL обновляет только существующие поля. Статус зафиксирован как проверенный на чистой локальной CI базе (run `46836565313`). Не повторять эту работу без нового доказательства регрессии.
- **Проверка формы жалобы от 5 декабря:** повторно просмотрены `useReportState.js`, `useModerationActions.js`, `ModerationModals.jsx` и `community-reports.ts`. По статическому просмотру новый дефект не найден; реальный Telegram WebView E2E остаётся невыполненным.
- **AUDIT-027 — архивированное сообщество в очереди жалоб:** это отдельное наблюдение, не дубликат AUDIT-012. При soft archive жалоба сохраняет pending status; queue RPC не исключает архивированное сообщество, тогда как resolve RPC отказывает с TX006. Предложено скрывать такую запись из очереди до восстановления, сохраняя саму жалобу. Исправление и pgTAP тест ещё не выполнены.
- **AUDIT-029 — порядок блокировок resolve/purge:** это отдельный потенциальный concurrency risk. Resolve блокирует report → community, permanent purge — community → cascade report. Deadlock не воспроизведён; двухсессионного теста нет. Не объявлять инцидентом и не менять lock order без локального concurrency regression test.
- **Постоянное физическое удаление сообщества с ON DELETE CASCADE** уже описано в раннем архитектурном аудите как существующее поведение для связанных записей, включая жалобы. Это не новая находка и не предлагается менять retention semantics.

### Подтверждение CI после последнего документационного этапа

- GitHub Actions run `47660199608` завершился `success` для code state до последующих документационных уточнений. После этого сделаны только doc commits `72b65b503e5099c273f58588c07c61487a432ccf` (`AUDIT_PROGRESS.md`) и `5895d52ec0b9bbd856ef0e7f2cba9e51e733fe61` (`AUDIT.md`); код не менялся.
- Успешны: production build, unit tests, Deno type-check, запуск локального Supabase, clean migration reset, database regression tests и build output verification.
- CI подтверждает состояние кода на проверенном commit; он не подтверждает ручной Telegram E2E или реальную двухсессионную concurrency проверку.


## Общий статус

Аудит и рефакторинг продолжаются. Структурная декомпозиция уже выполнена в рабочей ветке, но это **не означает, что все новые модули и все бизнес-сценарии полностью проверены**. Текущая задача — независимо проверить корректность переноса логики из монолитных файлов в новые модули, проверить API/SQL и закрыть пробелы тестирования.

## Карта работ

| Область | Статус | Примечание |
|---|---|---|
| Инвентаризация репозитория и стека | Проверено | React 18, Vite, Supabase Edge Functions/Postgres, Telegram Bot API/WebApp |
| Frontend — разбиение монолитного App | Структурно выполнено; логический аудит в работе | Проверяется сохранение поведения в новых hooks/components |
| Frontend — навигация и жизненный цикл | Частично проверено | Сверены ключевые lifecycle hooks с исходным App; нужен полный сценарный проход |
| Frontend — сообщества, каталог, поиск, голосование, избранное | Частично проверено | Серверный kind-фильтр, точные totals и транзакционная проверка approval прошли CI; дальше — workflow/E2E и пагинация при росте свыше 1000 на тип |
| Frontend — модерация, поддержка, профиль, уведомления | Частично проверено | Старые pending edits защищены на handler и SQL уровнях; проверить полный owner edit → queue → approve/reject → notifications и гонки |
| Frontend — реклама и платежный UI | Не завершено | Сохранить действующие пользовательские сценарии и контракты |
| CSS и визуальная регрессия | Частично проверено | Разбиение файлов сравнивалось по содержимому; визуальный E2E в Telegram не выполнен |
| API routing и handlers | Маршрутизация всех 51 actions сверена; логический аудит в работе | Проверить авторизацию, валидацию и RPC-контракты по каждому домену |
| Telegram initData / bot webhook | Частично проверено | Проверяется корректность auth и соответствие webhook-конфигурации |
| SQL-функции, RLS, ACL, SECURITY DEFINER | Частично проверено; обнаружен migration drift | В production есть rate-limit table/functions/triggers, отсутствующие в tracked migrations; см. AUDIT-004 |
| История SQL migrations | Локальная чистая установка проверена; production ledger ранее сверялся read-only | Не применять production migrations; отдельно проверять legacy-файлы и порядок |
| Платежи, ledger, refunds, outbox | Частично проверено | Не менять подтверждённо работающую логику без доказанной причины |
| Storage и загрузка изображений | Частично проверено | Остались проверки валидации содержимого и очистки orphan-файлов |
| Тесты и CI | Проверено для HEAD `bfed600b1afb8ddfc15b57bd30d75e3048748eb4` | CI run `47652295135`: build, 175/175 unit tests, Deno check, clean migration reset, pgTAP включая category guard, и build output прошли; Telegram E2E отдельно не выполнялся |
| Production Telegram E2E | Не выполнено | Требуется ручная проверка в реальном Mini App и с реальным ботом |

## Проверки последнего завершённого CI

GitHub Actions run `47649225141` для code HEAD `2c5cc208b2c51420c61e775588b0a1d9560dfa3c` завершился `success`.

Подтверждены шаги:
- production build;
- unit tests: **175 passed, 0 failed**;
- Deno type-check Supabase Edge Functions;
- запуск локального Supabase;
- применение всех tracked migrations к чистой локальной базе;
- pgTAP regression tests: `catalog_search.test.sql` и `leaderboard.test.sql` отмечены как `ok`;
- `All tests successful / Result: PASS`;
- проверка build output.

Дополнительно в этом code HEAD включена повторная проверка старых ожидающих owner edits перед approval. Это проверено статическим regression test и проходит полный CI; ручной сценарий в Telegram не выполнялся.

CI относится к локальной тестовой среде. Production migrations не запускались, deployment не выполнялся.

## Текущие замечания аудита

### AUDIT-001 — webhook: ложное срабатывание после декомпозиции API

- Статус: **закрыто, дефект не подтверждён**.
- Повторная проверка `fix/refactor-stability` показала, что вызовы не потеряны: `handlers/promotions-public.ts` вызывает `ensureWelcomeWebhook(verifiedBotToken)` перед созданием счёта Telegram Stars; `handlers/connected-chats.ts` вызывает её перед загрузкой подключённых сообществ.
- В `api/index.ts` остался только лишний импорт `ensureWelcomeWebhook`; это не влияет на поведение. Само действие `setWebhook` осталось внутри двух исходных сценариев, а не запускается на каждом запросе Mini App.
- Поэтому никаких изменений webhook/Telegram-конфигурации не требуется. Удаление одного неиспользуемого импорта можно сделать отдельной чистящей правкой, но сейчас оно не нужно и не меняет функциональность.

### AUDIT-002 — противоречивые промежуточные выводы в отчёте миграций

- Статус: исправлено в `docs/AUDIT.md`.
- Итог: теперь явно разделены результаты первого прохода (23 совпадения по версии/имени) и последующей сверки, подтвердившей SQL-содержимое всех 41 записей production ledger после восстановления 8 файлов и исправления 10 имён/timestamp-файлов. Остаются 11 legacy-файлов, для которых соответствие отдельным ledger entries нельзя доказать только по имени.

## Правила следующих изменений

1. Проверять исходное поведение и все места вызова до изменения кода.
2. Исправлять только подтверждённые проблемы и сохранять бизнес-правила.
3. Делать небольшие законченные изменения, добавлять регрессионные тесты.
4. После изменений запускать подходящие проверки и фиксировать фактический результат.
5. Не деплоить, не менять `main`, не запускать production migrations и не менять реальные Telegram webhook без отдельного разрешения.
6. Не считать область завершённой только потому, что она вынесена в отдельные файлы или прошла type-check.

## Текущая точка остановки и следующий конкретный шаг

- Последний завершённый кодовый этап: серверный фильтр каталога/точные totals и атомарная защита approval owner edits на SQL-уровне. Code HEAD `bfed600b1afb8ddfc15b57bd30d75e3048748eb4`; полный CI run `47652295135` завершился success.
- CI подтвердил production build, **175/175 unit tests**, Deno type-check, локальный Supabase start, clean migration reset, pgTAP regression suite и build output. Новый `community_edit_review_category_guard.test.sql` отмечен как `ok`; `catalog_search.test.sql` и `leaderboard.test.sql` также проходят; `All tests successful / Result: PASS`.
- Каталог использует серверный `p_kind` (`bot` / `community`) и отдельный `tx_catalog_counts()` для точных totals без лимита 1000. На каждый тип выдача всё ещё ограничена 1000 строками; при росте одного типа потребуется пагинация.
- Approval старых pending edits проверяется дважды: handler проверяет payload до RPC, а `tx_review_community_edit` теперь повторно валидирует kind и категории внутри транзакции после блокировки revision/community. Категории блокируются `FOR SHARE` до завершения обновления, чтобы их active/slug не изменились между проверкой и применением. Невалидный kind, malformed/duplicate category IDs, неактивные или несовпадающие категории блокируют approval. Отклонение заявки сохраняется.
- Проверен маршрут вызова: поиск по репозиторию нашёл только API handler, который вызывает `tx_review_community_edit`; прямых дополнительных callers не найдено.
- Проверка полного workflow owner edit → moderation queue → approve/reject → notifications/admin report выполнена статически по frontend hook, API handlers, RPC/migrations и regression tests; подробности внесены в `docs/AUDIT_COMMUNITY_EDITS.md`. Payload title/description/kind/category_ids/avatar_path/website_url сверен с формой и SQL. Legacy website_url/avatar, отчёт changed_fields, TX409 для admin edit при pending revision и TX006 при повторном approval покрыты кодом и тестами. Остались ручной Telegram E2E и реальный двухсессионный DB concurrency test; их не считать выполненными.
- Не повторять AUDIT-012 и статическую проверку формы жалобы: они уже пройдены в предыдущих этапах. Следующий конкретный участок — завершить AUDIT-027: подготовить штатную forward migration с фильтром архивированных communities в `tx_report_queue_page`, добавить pgTAP сценарий archive → hidden → restore → visible и прогнать полный CI. Перед созданием migration file использовать локальный Supabase CLI; не редактировать исторические миграции. AUDIT-029 оставить отдельным потенциальным риском до возможности выполнить двухсессионный concurrency test.
- Сравнение `main...fix/refactor-stability` на момент последней сверки: diverged, 1310 commits ahead / 198 behind. Не выполнять merge/rebase всей ветки. Для будущего переноса — выборочная интеграция проверенных модулей на свежую базу `main`.
- Снежный overlay уже восстановлен в рабочей ветке: `src/components/common/HolidayEffects.jsx` → mount в `src/app/App.jsx` → `src/styles/13-holiday-effects.css`, импортированный в `src/styles/index.css`. При будущей интеграции сохранять этот компонент; не менять количество, внешний вид, скорость или поведение снежинок.
- Не выполнено: ручной Telegram E2E, полный frontend/API/SQL/payment/storage audit, выборочный перенос в `main` и production deploy.

## Следующие участки

1. Завершить проверку frontend-декомпозиции: состояния, hooks, зависимости эффектов, обработка ошибок и все основные пользовательские сценарии.
2. Сверить все API actions с маршрутизаторами и handlers, проверить авторизацию и валидацию каждого действия.
3. Продолжить аудит SQL/RLS/ACL/SECURITY DEFINER и транзакционной конкурентной логики.
4. Проверить полный lifecycle платежей, возвратов, платных размещений и фоновых задач.
5. Проверить Telegram webhook, Storage, уведомления и восстановление после сетевых ошибок.
6. Обновить и расширить интеграционные тесты; отдельно отметить то, что невозможно проверить без реального Telegram.


## Контрольная точка — 2 декабря 2026

- Актуальный PR #3 остаётся open/draft. Проверенная ветка: `refactor/project-structure`; base `main`: `86f78ddfa766448fd4675824e3e6960be007ef08`.
- Проверенный head перед обновлением этого журнала: `cf9249663494ddb3edaf72a174f5062a68ce7704`.
- CI run `46728472136` для этого head: completed/success. Все шаги успешны: production build, unit tests, Edge Functions type-check, local Supabase startup, применение миграций к чистой локальной БД, build output verification.
- Ветка уже содержит исправление multi-category каталога в `20261201110000_harden_tx_categories.sql` и regression test; CI выше подтвердил clean migration apply на данном head.
- Новый подтверждённый пункт AUDIT-016: production rate-limit таблица/RPC/trigger-функции и два триггера отсутствуют в tracked migration chain. `002_repair.sql` вызывает `tx_rate_limit_consume` только при повторной активации отменённого голоса. Чистый DB reset не выполняет этот runtime path, поэтому зелёный CI не ловит дефект. Для избранного production trigger ограничивает 60 операций/час, но clean install такого триггера не имеет.
- Production сверка выполнялась только SELECT по системному каталогу и определениям функций/триггеров. Никаких DDL, DML, migrations или настроек production не выполнялось.
- Следующий конкретный шаг: подготовить локальный checkout и Supabase CLI, затем через `supabase migration new` создать миграцию, восстанавливающую согласованный rate-limit механизм (таблица, constraints/indexes, RLS/ACL, функции и triggers), не меняя текущие лимиты 30 голосов/час и 60 действий избранного/час. Добавить runtime SQL tests для insert, повторной активации, превышения лимита, delete/insert favorites и rollback при TX429. До появления локального checkout/CLI не создавать migration filename вручную.
- После этого продолжить каталог SECURITY DEFINER и проверку оставшихся функций с `search_path = public, pg_temp`, затем notification outbox для `tx_resolve_report`, storage lifecycle и frontend scenario audit.
- Merge, deploy, production migrations и изменение Telegram webhook остаются запрещены без отдельного явного разрешения пользователя.


### Дополнение к SQL-аудиту — 2 декабря 2026

- Проверен production EXECUTE ACL всех функций схемы public. Публично доступные SECURITY DEFINER RPC ограничены четырьмя ожидаемыми read-only функциями: `tx_catalog`, `tx_categories`, `tx_leaderboard`, `tx_media`.
- Две promotion trigger functions имеют EXECUTE через PUBLIC, но не являются SECURITY DEFINER и не могут вызываться как обычные SQL-функции; у `anon`, `authenticated` и `service_role` нет CREATE на public. Подтверждённого пути эксплуатации через search_path не найдено.
- CI run `46830938031` для head `74ce7192985d967915aa57f927c4b183d1375924` завершился успешно, включая unit tests и clean local DB migration apply.
- Следующий шаг остаётся конкретным: воспроизвести недостающие rate-limit объекты в новой штатно созданной миграции и добавить runtime SQL-проверки. В текущей среде нет локального checkout/Supabase CLI, сетевой clone из контейнера недоступен; поэтому миграционный файл вручную не создавался и production не менялся.


### Уточнение migration drift — все API зависимости rate-limit

Дополнительная проверка всех 29 API handler modules в PR подтвердила восемь прямых вызовов `tx_rate_limit_consume`: `click`, `unvote`, `report_submit`, `promotion_invoice`, `upload_url`, `support_create`, `support_reply`, `telegram_preview`. На чистой базе без определения функции все эти операции будут завершаться ошибкой до основного действия. Также повторная активация отменённого голоса вызывает RPC из `002_repair.sql`, а избранное теряет production trigger rate-limit. Это расширяет impact AUDIT-016: проблема затрагивает не только edge cases голосования, а восемь основных API flows.


### Retention rate-limit таблицы

Production `api_rate_limits` сейчас содержит 45 строк (~80 kB), PK по `(action_key, actor_tid)` и индекс по `window_started`; RLS выключен, прямые grants есть только у postgres. `pg_cron`/`pg_net` и `cron.job` отсутствуют, tracked cleanup не найден. Внешний cleanup не исключён. Зафиксировано как долгосрочная задача retention, не как текущий инцидент.


### Проверка Telegram Stars refund reconciliation

- Просмотрены `20261201160000_durable_promotion_payment_ledger.sql` и `supabase/functions/bot-webhook/payments.ts`: durable ledger, duplicate charge conflict, refund lease/recovery и outbox.
- Сверена логика `findRefundInStarHistory` с официальным Bot API 10.5: refund transaction сохраняет исходный charge ID, а получатель отражается в `receiver`; текущая проверка charge ID + user ID соответствует спецификации. По истёкшему lease повторный refund API не вызывается — только сверка истории, при неполной истории операция переводится в ручную проверку.
- Платёжный код не менялся. Действующая логика платежей пользователя сохранена.


### Решение пользователя — правила голосования и rate limit (2 декабря 2026)

Это зафиксированное продуктовое решение для последующего обсуждения, а не задача на немедленное изменение кода:
- Один Telegram-пользователь может иметь не более одного активного голоса за конкретное сообщество. Повторное нажатие обрабатывается существующей логикой голосования/отмены; не превращать повторные нажатия в дополнительные голоса.
- Общее количество голосов сообщества не должно иметь искусственного верхнего потолка: если 10 000 разных пользователей проголосовали, должны учитываться все 10 000 голосов.
- Не путать повторные действия одного аккаунта (риск спама/накрутки) с голосами от разных пользователей (реальная популярность сообщества).
- Rate limit не удалять, не ослаблять и не перенастраивать в рамках текущего аудита только на основании этого обсуждения. Сначала отдельно разобрать назначение и влияние каждого лимита; вернуться к продуктовому решению позже, по мере рассмотрения конкретных проблем.
- До отдельного решения пользователя считать вопрос открытым. Не вводить глобальный лимит на число голосов сообщества и не менять существующие лимиты/механизм автоматически.

Связанный технический пункт: AUDIT-016 описывает migration drift rate-limit объектов между production и tracked migrations. Это отдельная техническая проблема воспроизводимости чистой установки; её исследование не означает согласование продуктовых лимитов или разрешение менять их.


## Контрольная точка — продолжение 2 декабря 2026

- Повторно прочитаны `AGENTS.md`, `docs/AUDIT_PROGRESS.md` и `docs/AUDIT.md`; PR #3 открыт, draft, не merged. Head на момент проверки до этого обновления: `219fd50fbfa91d39df2c24705c18e22de4a8987b`; base `main`: `86f78ddfa766448fd4675824e3e6960be007ef08`.
- CI run `46834863799` для этого head был `in_progress` (frontend production build выполнялся); не считать его успешным, пока не будет получен финальный статус.
- В `docs/AUDIT.md` и этом журнале записано продуктовое решение пользователя: один голос на пользователя/сообщество, без глобального потолка голосов от разных пользователей; rate limit пока не менять, вернуться к оценке позже. Это открытое решение, не техническое разрешение на изменение лимитов.
- Продолжена проверка `AUDIT-012`: подтверждено, что `20261201210000_lock_staff_authorization_admin_actions.sql` уже заменяет `tx_resolve_report` версией с блокировкой профиля сотрудника `FOR UPDATE` до блокировки жалобы/сообщества. Однако in-app notification всё ещё вставляется отдельным best-effort запросом в `community-reports.ts` после commit RPC; атомарной гарантии нет. Отдельного runtime/integration теста этой доставки не найдено.
- Следующий конкретный шаг: спроектировать атомарную запись in-app уведомления внутри `tx_resolve_report` (с сохранением существующего текста/полей уведомления и first-decision-wins), добавить SQL regression test на rollback/commit вместе с решением по жалобе; внешнюю Telegram DM отправку оставить best-effort. Для миграции использовать штатный Supabase CLI в локальном checkout; пока среда недоступна, migration filename вручную не создавать.
- Rate-limit migration drift AUDIT-016 остаётся отдельной технической задачей воспроизводимости clean install. Не менять продуктовые лимиты и не запускать production migrations.
- Текущий PR head после записи этой контрольной точки нужно будет обновить по результату GitHub commit; main, deployment и production database не изменялись.


## Контрольная точка — кодовое исправление AUDIT-012 (2 декабря 2026)

- Пользователь подтвердил, что нужно переходить от одного аудита к реальной последовательной перестройке/замене основы проекта. Продолжать изменения в `refactor/project-structure`, не ограничиваться отчётами. `main`, production deploy и production database не менять без отдельного прямого разрешения.
- Реализовано в коде: `supabase/migrations/20261201210000_lock_staff_authorization_admin_actions.sql` обновляет `tx_resolve_report` так, чтобы запись in-app уведомления пользователя происходила в одной транзакции с решением по жалобе и изменением сообщества. При сбое уведомления транзакция должна откатиться.
- Из `supabase/functions/api/handlers/community-reports.ts` удалён отдельный INSERT в `notifications`; отправка Telegram DM сохранена как best-effort.
- Добавлен тест `tests/report-resolution-atomic-notification.test.js` на структуру атомарного SQL-контракта и отсутствие дублирующего INSERT в handler. Это статический тест; runtime rollback/commit тест ещё не сделан.
- Production migration ledger проверен SELECT-запросом: `20261201210000` не применена. Production не изменялся.
- Коммиты изменений: migration `e363254cc18e61abc082e1c38c16bed39a1d9901`, handler `096bfbe98cd157176d0459557068598093b6390b`, test `47e985fcb29c119227dff88c30a855df99644ec0`.
- CI run `46835728631` для актуального head `47e985fcb29c119227dff88c30a855df99644ec0` находится в `in_progress`; ждать финального статуса, не заявлять успех.
- Следующий конкретный шаг: получить результат CI; если clean migration reset и unit tests зелёные, добавить/выполнить runtime SQL test для rollback/commit уведомления. Затем продолжить аудит/перестройку SQL-функций, не меняя rate-limit product semantics. AUDIT-016 остаётся только задачей согласования production migration drift, а не разрешением менять лимиты.


## Дополнение к контрольной точке — runtime SQL test и CI (2 декабря 2026)

- Создан `supabase/tests/report_resolution_atomic_notification.test.sql` (pgTAP): проверка forced notification failure с rollback статуса жалобы и community action; затем успешный resolve с ровно одной in-app notification.
- В `.github/workflows/refactor-check.yml` добавлен запуск `supabase test db` после `supabase db reset --local`.
- Предыдущий CI run `46835854050` упал не из-за кода: `supabase/setup-cli@v1` не смог получить latest release из-за GitHub API rate limit. CLI закреплён на версии `3.5.0`; актуальный run для commit `b981d318eb05d39a110bff746566e510499805a9` — `46836159591`, на момент записи в процессе.
- Следующий шаг: проверить финальный статус `46836159591` и особенно `Run database regression tests`. При ошибке исправить SQL test/CI по фактическому логу; после зелёного результата продолжить аудит/перестройку следующих базовых модулей. Product rate-limit semantics не менять.


## Контрольная точка — исправление и runtime-проверка AUDIT-012 (2 декабря 2026)

- Актуальный PR #3: open/draft/not merged. Ветка `refactor/project-structure`, head на момент этой записи: `0850d70f5c9849c684beb863371f25fd0613afde`; base `main`: `86f78ddfa766448fd4675824e3e6960be007ef08`.
- Runtime pgTAP test выявил ещё одну реальную ошибку в `tx_resolve_report`: функция пыталась обновить `community_reports.review_comment`, которого нет в схеме, созданной tracked migrations. Из-за этого и обработка жалоб ломалась на чистой базе до вставки уведомления.
- Исправлено в commit `0850d70f5c9849c684beb863371f25fd0613afde`: UPDATE теперь меняет только существующие поля `status`, `resolved_at`, `resolved_by`. Текст комментария модератора по-прежнему включается в атомарное in-app уведомление и возвращаемый JSON RPC; несуществующий столбец больше не используется.
- CI run `46836565313` для head `0850d70f...` завершился success. Успешны production build, unit tests, Edge Functions type-check, запуск local Supabase, применение всех tracked migrations на чистую БД, `supabase test db` (pgTAP runtime test) и build output verification. Это подтверждает тестовый сценарий на локальной CI базе, не production.
- Второй дублирующий run `46836571272` на тот же commit на момент проверки ещё выполнялся; для подтверждения использован полностью завершённый успешный run `46836565313`.
- Предыдущие записи о том, что runtime-проверка ожидает CI, устарели и superseded этой контрольной точкой.
- Следующий конкретный участок реальной перестройки: продолжить SQL/API аудит с проверкой корректности report/support lifecycle и затем разобрать migration drift AUDIT-016 в отдельной безопасной миграционной задаче. Не менять rate-limit продуктовые лимиты, не применять production migrations. Для каждого найденного дефекта — воспроизведение на чистой БД, исправление в рабочей ветке и регрессионный тест.
- `main`, production deployment, production database и Telegram webhook не изменялись; merge/deploy не выполнялись.


## Контрольная точка — покрытие support lifecycle (2 декабря 2026)

- После закрытия AUDIT-012 начат следующий участок SQL/API lifecycle: support tickets.
- Добавлен `supabase/tests/support_workflows.test.sql` с 16 pgTAP assertions: атомарное создание ticket + first message; корректный переход в waiting_user после staff reply; закрытие и единственное уведомление при переходе в resolved; отсутствие дублирующего уведомления при повторном resolved; reopen после ответа владельца; запрет ответа чужому пользователю; сохранение лимита пяти активных обращений и отказ шестому.
- Тест опирается на текущие RPC и не меняет лимиты/поведение продукта. Код handlers и support migration пока не менялись.
- Commit теста: `e15b3ec61fde7f907bff522e17a473ccad57c882`. CI runs `46837195606` и `46837203967` для этого head на момент записи выполнялись; build, unit tests, Edge Functions type-check уже прошли, local Supabase ещё запускался. Результат migration reset и pgTAP test пока не подтверждён.
- Следующий конкретный шаг: дождаться завершения `supabase test db`; исправить тест только по фактическому логу. После зелёного результата оценить покрытие оставшихся support edge cases и продолжить API/SQL аудит.
- Последняя подтверждённая полностью зелёная проверка перед этим тестом: CI run `46836565313` для `0850d70f5c9849c684beb863371f25fd0613afde` (включая clean migrations и pgTAP AUDIT-012).
- `main`, production database, production deployment и Telegram webhook не менялись; PR #3 остаётся open/draft/not merged.


## Контрольная точка — 5 декабря 2026: восстановление модульной версии

Рабочая ветка стабилизации: `fix/refactor-stability`, создана отдельно от исходной `refactor/project-structure`. Production `main` не изменялась. Изменения в этой ветке не публиковались автоматически.

### Подтверждённые расхождения при сравнении с актуальной main

- В перенесённой карусели отсутствовали навигационные точки; обработка быстрых и прерванных свайпов могла оставлять индекс и CSS transform в несогласованном состоянии.
- Главная и каталог потеряли раздельное отображение ботов и каналов/чатов; рейтинг не имел отдельного режима ботов.
- Экран добавления и редактирования не полностью поддерживал тип `bot` и соответствующие категории.
- В модульной версии отсутствовали экраны подписок на категории и предложений по улучшению, их API actions и часть SQL-миграций.
- Кнопка отправки жалобы блокировалась до нажатия при коротком тексте категории «Другое», хотя проверка уже выполнялась в submit handler.

### Восстановления в fix/refactor-stability

- Восстановлены точки карусели и защита от устаревших transitionend, прерванных переходов и быстрого повторного свайпа.
- Возвращены раздельные списки ботов и сообществ на главной/в каталоге, отдельный рейтинг, добавление и редактирование ботов, фильтрация bot-категорий.
- Возвращены экраны подписок на категории и предложений, состояние и actions, API handlers `category-subscriptions.ts` и `improvement-suggestions.ts`.
- Добавлены миграции для bot-kind, bot-категорий, leaderboard по типам, предложений, подписок и условного исправления прямого admin-edit RPC.
- Кнопка отправки жалобы блокируется только во время отправки; проверка короткой причины выполняется в обработчике отправки.
- Создана общая [техническая карта](TECHNICAL_MAP.md), обновлены frontend/backend/API/database/Telegram docs.

### Проверки и ограничения

- На commit `cd4e486de1b0c924fdc3ee504fa20e3899447237` workflow `47482578655` подтвердил production build, unit tests и Deno type-check Supabase Edge Functions.
- Полный этап local Supabase / `supabase db reset` / `supabase test db` ещё не подтверждён. Предыдущий запуск local Supabase начал применение всех новых миграций, включая `20261205010000_allow_bot_type_in_admin_community_edits.sql`, но был отменён новым push до этапов reset и pgTAP.
- Read-only проверка production RPC `tx_admin_edit_community` подтвердила, что текущая live-функция ограничивает типы `channel/group/supergroup` и не принимает `bot`. Для неё подготовлена условная миграция; в production она не применялась.
- Расхождение production migration ledger и tracked SQL остаётся отдельным риском. Миграции rate-limit не переносились наугад.
- Production DB, webhook и deployment не изменялись; выполнен только read-only запрос определения функции.

### Следующие шаги

1. Дождаться полного clean migration reset и DB regression tests на актуальном head.
2. После зелёного CI провести ручную проверку карусели, жалоб, каталога, рейтинга, добавления/редактирования ботов, подписок и предложений в Telegram WebView.
3. После стабилизации продолжить рефакторинг только по актуальной технической карте и отдельно сверить модульную ветку с `main` перед любым merge.


## Контрольная точка — 5 декабря 2026: полный CI и дополнительная защита карусели

- Актуальный head ветки стабилизации: `65418da359fabe402addf78bfc2465999466ef95`.
- На этом commit workflow [47483104814](https://github.com/TendorX/BendorX/actions/runs/47483104814) завершился с `success`: production build, unit tests, Deno type-check Supabase Edge Functions, запуск локальной Supabase, применение всех tracked migrations к чистой базе, DB regression tests и проверка build output.
- В `PromotionCarousel.jsx` обработчики завершения transition не завершают переход, пока активен горизонтальный drag. Это сохраняет управление жестом за pointer handlers; при tap-подобном жесте завершение перехода не блокируется только из-за наличия pointer capture.
- Регрессионный тест проверяет оба transition guard и защиту от устаревшего `transitionend`. Это статическая проверка исходного кода; полноценный browser/Telegram WebView E2E не запускался.
- Production `main`, deployment и production Supabase не менялись. Clean DB/pgTAP подтверждены только в CI окружении.
- Следующий обязательный шаг перед merge/deploy: ручной прогон в Telegram WebView (быстрые свайпы, pointer up/cancel/lost capture, autoplay и границы бесконечного цикла; отправка жалоб и переключение вкладок во время запроса). После этого можно продолжать перенос следующего модуля по `docs/TECHNICAL_MAP.md`.


## Дополнение к плану — баннер (5 декабря 2026)

- По решению пользователя текущий вариант баннера пока оставляем без изменений.
- Задача на будущее: отдельно доделать баннер и согласовать визуальный результат.
- До отдельного возвращения к этой задаче не менять баннер в рамках текущей стабилизации.


## Контрольная точка — дополнительная статическая проверка карусели и жалоб (5 декабря 2026)

- Повторно просмотрены PromotionCarousel.jsx, связанные CSS-правила 10-support-and-banner-carousel.css, useReportState.js, useModerationActions.js, ModerationModals.jsx и API handler community-reports.ts.
- В карусели подтверждены: touch-action: pan-y для сохранения вертикальной прокрутки, отдельная обработка горизонтального drag, отмена fallback при начале горизонтального жеста, защита от устаревшего transitionend и восстановление snap-позиции. По статическому просмотру нового подтверждённого дефекта не найдено.
- В форме жалобы кнопка блокируется только на время отправки; проверка минимальной длины причины для категории «Другое» остаётся в submit handler. Backend повторно проверяет категорию, описание, доступность сообщества и ограничение частоты.
- Изменения кода по результатам этого просмотра не потребовались. Статическая проверка не подтверждает pointer/touch поведение на реальном устройстве и не заменяет ручной E2E в Telegram WebView.
- Следующий шаг без изменений: получить ручной результат пользователя по карусели и жалобам. До этого не начинать перенос следующего frontend-модуля и не выполнять merge/deploy.

## Контрольная точка — 5 декабря 2026: приватные invite-ссылки в миграции bot-kind

- При статическом аудите цепочки создания сообществ сопоставлена функция `tx_submit_multi_complete` в миграциях `20261201234000_atomic_community_submission.sql` и `20261204082900_add_telegram_bot_kind.sql`.
- Найден дефект: миграция добавления типа `bot` случайно удвоила обратные слеши в regex проверки приватной invite-ссылки. В PostgreSQL regex это меняло смысл экранирования и могло отклонять корректные ссылки `t.me/+...` и `t.me/joinchat/...`.
- Исправлено в `20261204082900_add_telegram_bot_kind.sql`: шаблон возвращён к точному исходному выражению. Сама логика типов сообществ и проверка username бота не менялись.
- Добавлен тест в `tests/community-submission-atomic.test.js`: сравнивает шаблон invite URL между исходной атомарной функцией и bot-kind migration, чтобы миграция расширения типов не меняла постороннюю валидацию.
- Промежуточный CI run `47486035427` завершился failure только на первом варианте нового теста: ошибка была в самом extractor теста, не в runtime-коде. Extractor заменён на поиск литерального префикса/суффикса. Не считать этот промежуточный run результатом проверки исправленного теста.
- Для head `47fddb7033e718647cc13b57042c805803e9f81b` CI run `47486082499`: production build, unit tests и Deno type-check завершились успешно; на момент записи запуск локальной Supabase ещё выполнялся, clean migration reset и pgTAP не завершены. Требуется дождаться финального статуса.
- Изменения сделаны только в `fix/refactor-stability`. Production migrations, база, Telegram webhook и deployment не менялись.
- Ручная проверка карусели и жалоб в Telegram WebView всё ещё ожидается от пользователя; до неё следующий крупный frontend-перенос не начинать.
- Дополнительная сверка GitHub refs: PR #3 (`refactor/project-structure`) уже merged 2 декабря 2026, merge commit `b6017a9d621d1ccf646574c324d022a2792d29be`. Текущий `main` — `d4a44b44945e7e9ea64491a07dca1090e1e22271`; рабочая `fix/refactor-stability` на момент сравнения — `47fddb7033e718647cc13b57042c805803e9f81b`. GitHub compare показывает diverged: рабочая ветка ahead 930 / behind 186 от текущего `main`, merge base `86f78ddfa766448fd4675824e3e6960be007ef08`. Не выполнять merge/cherry-pick массово; перед любым переносом нужен отдельный анализ diff по актуальному main и прямое согласование пользователя.
- Следующий конкретный шаг: получить итог CI для актуального head после обновления этого журнала; затем продолжить статический SQL/API аудит, пока ручной Telegram E2E не выполнен.


## Контрольная точка — 5 декабря 2026: invite validation, payment maintenance и следующий SQL участок

- Актуальный head до этой записи: `72af7d0eb8e9141c837938c59619bf2b57283289` в `fix/refactor-stability`.
- CI run [47487112463](https://github.com/TendorX/BendorX/actions/runs/47487112463) завершился `success`. Подтверждены production build, unit tests, Deno type-check, запуск локальной Supabase, применение всех tracked migrations к чистой базе, pgTAP database regression tests и build output verification.
- SQL-тест `supabase/tests/community_submission_invite_links.test.sql` проверяет три допустимых формата приватной Telegram invite-ссылки, регистр домена и два недопустимых варианта. Все pgTAP тесты прошли.
- В `20261204082900_add_telegram_bot_kind.sql` оператор проверки домена согласован с backend по регистронезависимому сравнению (`!~*`). Извлекатель regex в `tests/community-submission-atomic.test.js` адаптирован к этому оператору. Промежуточный run `47487052060` поймал несовместимость тестового извлекателя с новым оператором; это исправлено в commit `72af7d0eb8e9141c837938c59619bf2b57283289`, после чего полный CI прошёл.
- В `supabase/functions/api/handlers/community-submission-create.ts` уведомление об административном добавлении теперь отображает тип `bot` как «Бот», а не как «Группа / чат». Добавлена статическая регрессионная проверка.
- Дополнительно просмотрены payment webhook, ledger RPC, refund reconciliation, notification outbox и `promotion-maintenance`. В самом обработчике возвратов повторная выдача refund после истёкшего lease не выполняется: используется только сверка истории Telegram. Код платежей не менялся.
- Подтверждён незакрытый эксплуатационный пробел: Edge Function `promotion-maintenance` существует и защищена HMAC, но в `.github/workflows` нет расписания/вызова, а в `supabase/config.toml` нет настроенного scheduler. Поэтому автоматический периодический drain outbox и восстановление истёкших refund leases пока не подтверждены. Webhook запускает обработку при отдельных событиях оплаты, но это не заменяет регулярный worker. Не считать maintenance scheduler активным; перед включением нужно отдельно согласовать место запуска, secrets и deployment.
- AUDIT-016 остаётся открытым: tracked migration chain не содержит определения `tx_rate_limit_consume` и связанных production rate-limit объектов, хотя `002_repair.sql` вызывает функцию при повторной активации голоса, а API handlers используют rate-limit RPC в нескольких основных сценариях. Чистый migration reset сам по себе этот runtime путь не покрывает. Продуктовые лимиты и правила голосования не менялись.
- Следующий конкретный шаг: продолжить AUDIT-016 — сверить все вызовы rate-limit с текущими tracked migrations и тестами, определить точный недостающий SQL-контракт, затем подготовить миграцию штатным Supabase CLI в локальном checkout и добавить runtime pgTAP тесты. До получения достоверного определения production-объектов и локальной проверки не создавать миграцию вручную и не менять production.
- Production `main`, production DB, secrets, Telegram webhook и deployment не изменялись. Ручной Telegram WebView E2E по карусели и жалобам всё ещё ожидается; крупный frontend-перенос не начинать до его результата.


### Уточнение AUDIT-016 по read-only сверке production — 5 декабря 2026

Production project `TendorX` (`jbqyndtrbqmvzghqihak`) проверен только SELECT-запросами через Supabase; DDL/DML, migrations, настройки и secrets не менялись.

Подтверждённый production контракт:
- `public.api_rate_limits`: `action_key text NOT NULL`, `actor_tid bigint NOT NULL`, `window_started timestamptz NOT NULL DEFAULT now()`, `hits integer NOT NULL DEFAULT 0`; primary key `(action_key, actor_tid)`; индекс `api_rate_limits_window_idx(window_started)`. В таблице только права postgres; RLS выключен.
- `public.tx_rate_limit_consume(text,bigint,integer,integer)`: SECURITY DEFINER, атомарный upsert по ключу действия и Telegram ID; скользящее окно; превышение вызывает `TX429`. Активный не заблокированный `master_admin` освобождён от счётчиков. EXECUTE есть у service_role/postgres, отсутствует у anon/authenticated.
- `trg_limit_vote`: BEFORE INSERT на `votes`, вызывает `tx_limit_vote()`; обычный новый голос расходует лимит 30/час, повторная запись уже существующей пары не расходует trigger-счётчик. Повторная активация отменённого голоса отдельно вызывает `tx_rate_limit_consume('vote', ...)` из `tx_vote`.
- `trg_limit_favorite`: BEFORE INSERT OR DELETE на `favorites`, вызывает `tx_limit_favorite()`; каждое добавление/удаление расходует лимит 60/час.
- API action limits, подтверждённые чтением текущих handlers: click 60/час; unvote 20/час; report_submit 10/час; promotion_invoice 5/час; upload 10/час; support_create 5/час; support_reply 30/час; telegram_preview 30/час. Для всех используется один production RPC `tx_rate_limit_consume`.

Дополнительно обнаружено расхождение веток:
- В текущем `main` есть миграция `20261204165147_master_admin_rate_limit_exemption.sql`, но в ней только переопределение `tx_rate_limit_consume` и очистка счётчиков master_admin.
- В tracked migration chain не найдено создание базовой таблицы, функции и двух trigger functions/triggers. Файл master-admin exemption зависит от этих объектов и сам по себе не восстанавливает их на чистой базе.
- В `fix/refactor-stability` отсутствует и эта main-only migration, поэтому будущая согласованная migration должна учитывать master_admin exemption, не полагаясь на отдельный файл из другой ветки.
- Продуктовые лимиты перечислены для точного восстановления, а не для изменения. Не добавлять общий лимит голосов сообщества и не менять значения.

Следующий шаг AUDIT-016: получить доступный локальный checkout с Supabase CLI и штатно создать migration через `supabase migration new`; восстановить production-контракт и добавить pgTAP runtime-проверки для atomic counters, лимитов, master_admin exemption, vote insert/reactivation и favorite insert/delete. Затем проверить чистый `supabase db reset` и SQL tests. До этого migration вручную не создавать и production не изменять.



### Сверка новых изменений main и повторная проверка AUDIT-016 — 5 декабря 2026

- При повторной сверке обнаружены изменения, добавленные в `main` после расхождения веток. В частности, commit `e2aa89218b195bd3aed91888db14e4bc45396a70` вынес уведомления подписчикам категорий в общий поток и добавил отправку после автоматической публикации администратором, а также после одобрения модератором. Commit `5c722283925c7cd0b25efad5d8f48047ab35f352` исправил переносы строк Telegram-сообщения.
- Эту функциональность перенесли выборочно в `fix/refactor-stability`, без массового слияния веток: добавлен `category-subscription-notifications.ts`, подключены оба сценария публикации, добавлена поддержка типа «Бот» в уведомлении модерации и регрессионный тест `tests/category-subscription-notifications.test.js`. Production Edge Function не развёртывалась.
- Повторная read-only проверка production `api_rate_limits` уточнила прежнюю запись: **RLS включён**, политик RLS нет, прямых table grants для `anon`, `authenticated` и `service_role` нет; права таблицы есть только у `postgres`. Предыдущая формулировка «RLS выключен» была неверной и считается исправленной.
- Подтверждены ACL функций: `tx_rate_limit_consume(text,bigint,integer,integer)` — SECURITY DEFINER, владелец postgres, `search_path=public, pg_temp`, EXECUTE разрешён `service_role`, запрещён `anon/authenticated`; `tx_limit_vote()` и `tx_limit_favorite()` — SECURITY DEFINER, вызов через триггеры, прямой EXECUTE у клиентских ролей и service_role отсутствует.
- `trg_limit_vote` — BEFORE INSERT на `votes`; `trg_limit_favorite` — BEFORE INSERT OR DELETE на `favorites`. Функция `tx_vote` отдельно вызывает `tx_rate_limit_consume('vote', ...)` при реактивации отменённого голоса.
- Production migration ledger содержит `20261204165147_master_admin_rate_limit_exemption`, но не содержит базовой миграции, создающей `api_rate_limits`, `tx_rate_limit_consume`, обе trigger functions и оба триггера. Поэтому master-admin migration зависит от объектов, отсутствующих в чистой tracked migration chain.
- Будущая базовая миграция должна быть упорядочена **до** `20261204165147_master_admin_rate_limit_exemption.sql`, восстановить действующий production-контракт (включая освобождение активного незаблокированного `master_admin`) и быть проверена чистым `supabase db reset` и pgTAP. Существующую уже применённую master-admin migration изменять нельзя.
- Тест-план: атомарный upsert/счётчик и сброс окна; превышение лимита с `TX429`; обход только для активного `master_admin`; отказ в обходе для заблокированного администратора; vote insert и повторная вставка; vote reactivation через `tx_vote`; favorite insert/delete; RLS и function ACL.
- Никакие DDL/DML, миграции, secrets, настройки, production deployment или webhook не менялись. Для создания миграции остаётся обязательным штатный `supabase migration new` в локальном checkout с Supabase CLI; в текущей рабочей среде нет локального checkout, Supabase CLI, Docker или локального Postgres.



### Восстановление rate-limit migration history — завершено в рабочей ветке, 5 декабря 2026

- Штатный Supabase CLI `supabase migration new restore_api_rate_limit_contract` выполнен в изолированном checkout GitHub Actions. Созданный CLI файл переупорядочен в `20261204165000_restore_api_rate_limit_contract.sql`, чтобы базовые объекты шли перед main-only `20261204165147_master_admin_rate_limit_exemption.sql`. Переименование timestamp-файла используется только для правильного порядка миграций.
- Миграция восстанавливает `api_rate_limits`, индекс, RLS без клиентских политик, SECURITY DEFINER RPC `tx_rate_limit_consume`, обе trigger functions и триггеры для голосов/избранного, а также ACL: RPC доступен только `service_role`, прямой доступ к таблице закрыт для API-ролей. Контракт включает исключение для активного незаблокированного `master_admin`.
- Добавлен `supabase/tests/rate_limits.test.sql` с 31 pgTAP assertion: ACL/RLS, atomic counter, лимит и `TX429`, сброс окна, активный/заблокированный master admin, вставка/повтор голоса, реактивация отменённого голоса и добавление/удаление избранного.
- Добавлен статический тест `tests/rate-limit-migration.test.js` для ключевых SQL-инвариантов.
- Проверка на чистой локальной Supabase прошла: `supabase start`, `supabase db reset --local`, `supabase test db`; также прошли `npm ci`, production build, `npm test`, Deno type-check и проверка build output. Полный workflow: https://github.com/TendorX/BendorX/actions/runs/47490305558.
- Временный bootstrap workflow, использованный только для запуска CLI в изолированном checkout, удалён. В репозитории остались только migration и тесты.
- Ветка `main` и production DB не изменялись; migration не применялась к production. При будущем переносе в `main` новая базовая migration сортируется перед уже существующей `20261204165147_master_admin_rate_limit_exemption.sql`; саму уже применённую migration изменять не нужно.
- При повторной сверке main-only функциональности подтверждено: bot preview metadata, автопрокрутка/точки баннерной карусели, improvement suggestions, category subscription UI/schema, bot categories и отдельные рейтинги уже есть в рабочей ветке; category subscriber delivery logic выборочно перенесена и покрыта статическим тестом. Массовое слияние веток по-прежнему не выполнялось.
- Следующий безопасный шаг — проверить итоговый CI на финальном SHA после удаления временного workflow и продолжить отдельный review main-vs-fix без массового merge. Ручные проверки Telegram WebView остаются отдельной проверкой; никаких UI-механизмов этим изменением не трогали.


### Повторная сверка main и восстановление разбиения длинных Telegram-отчётов — 5 декабря 2026

- Проверены последние изменения main после расхождения веток: уведомления подписчикам категорий, исправления шаблонных строк в отчётах и предложениях, preview metadata ботов, карусель баннеров, категории/рейтинги ботов и экран подписок. Основные функциональные изменения уже присутствуют в fix/refactor-stability; отправка уведомлений по категориям ранее перенесена отдельно.
- Найдено небольшое расхождение: в main длинные административные Telegram-отчёты разбиваются на сообщения до 3900 символов с нумерацией частей, а модульный sendAdminReport в рабочей ветке отправлял весь текст одним сообщением.
- Восстановлено разбиение через общий helper supabase/functions/_shared/telegram-message.js; API отправляет части последовательно и прекращает отправку при первой ошибке Telegram. Добавлен tests/telegram-admin-report.test.js: короткий текст, многострочный длинный отчёт, длинная строка без переносов, пустое сообщение и ограничение длины Telegram.
- Проверка helper выполнена на тестовых входах; GitHub Actions run 47491150745 завершился успешно на commit 4a2d302853821f15e01dd84565a7e0796c045f0c: build, unit tests, Deno type-check, чистый Supabase migration reset и pgTAP прошли.
- Ветка main, production Supabase, secrets, Telegram webhook и deployment не изменялись.
- Следующий P0/P1 шаг по платёжной части остаётся заблокированным до отдельного изолированного SQL review/E2E. Не создавать Supabase development branch и не включать платный compute без предварительного согласования стоимости.


## Контрольная точка — 5 декабря 2026: Telegram Stars

- Продолжена проверка durable payment ledger в рабочей ветке. Отдельный проект Supabase `BendorX-audit` используется только для синтетических SQL-тестов; production данные/секреты не копировались.
- Обновлена миграция `20261201160000_durable_promotion_payment_ledger.sql`: RLS включён на private ledger/events/outbox, прямые табличные привилегии отозваны; возврат за истёкший или ставший недоступным заказ освобождает pending promotion slot сразу.
- Добавлен `supabase/tests/telegram_stars_payments.test.sql` (14 pgTAP assertions). Точная миграция применена на изолированном проекте; все assertions прошли.
- Production read-only: в `public.promotions` 2 строки, в private ledger 2, events/outbox пусты. Private schema закрыта для прямого доступа API-ролей, но RLS на трёх private-таблицах пока выключен; исправление находится в рабочей миграции.
- В production активны API v137 и bot-webhook v9, использующие прежний прямой INSERT/PATCH `public.promotions`. Новый durable-ledger flow и `promotion-maintenance` в production не развернуты; `pg_cron`/ `pg_net` не установлены. Никакие production изменения не выполнялись.
- CI run `47492039381` для промежуточного commit `4a0c60e` завершился с 89/90 unit tests: найдено только неверное экранирование в новом статическом тесте. Исправление внесено в `84ed1f508848136b39a854a2f038c3764aab50d7`; повторный CI для него пока не подтверждён. Изолированный pgTAP прогон успешен.
- Следующий шаг: подтвердить CI на последнем head, затем продолжить аудит остальных backend lifecycle и не выпускать payment flow в production до отдельной согласованной проверки webhook/maintenance расписания.

- Дополнительная production-сверка: в `supabase_migrations.schema_migrations` среди версий `20261201160000`, `20261204165000`, `20261204165147` присутствует только `20261204165147`. Private payment tables/functions при этом существуют и содержат 2 ledger rows; их migration history расходится с текущей tracked chain. До выпуска требуется отдельная проверка порядка применения старой миграции и reconciliation — production не менять.
- Изолированный `BendorX-audit` после успешного прогона 14 pgTAP assertions поставлен на паузу. Проект не является полной копией production; использовались только синтетические fixtures.

- Повторная миграционная сверка: production ledger содержит 66 записей (head `20261204193411`). Последние 25 версий теперь восстановлены в `fix/refactor-stability` точным SQL из `statements[1]` и каноническими timestamp filenames; это включает payment ledger base `20261202084205`, favorite-toggle locking `20261202084208`, bot-type/category/leaderboard, rate-limit exemption, suggestions и category subscriptions. Ранее проверенные 41 старые версии составляют оставшуюся часть исторической цепочки.
- Выделение payment hardening и retimestamp двух branch-only migrations требует трёх CLI-generated migrations после production head. Временный workflow подготовлен, но не запущен автоматически; он ждёт ручного Run workflow в GitHub Actions.


---

## Контрольная точка — 6 декабря 2026: восстановлен рабочий журнал и уточнён метод

### Источник постоянного контекста
- Ветка: `fix/refactor-stability`.
- В ней уже существуют и должны поддерживаться файлы `AGENTS.md`, `docs/AUDIT_PROGRESS.md` и `docs/AUDIT.md`.
- SHA файлов на момент сверки: `AGENTS.md` = `dd6e27fb6d7ddc3403afe9fba9ceff5b34e53e63`; `docs/AUDIT_PROGRESS.md` = `fed403d7d2864e5dbaf23cc7ca22cebb85387af9`.
- Текущий HEAD ветки на момент обновления журнала: `17c32854f0c850310562ddddeaf2a292fdc9bf97`.
- HEAD `main` на момент сверки: `a6438bf3d46091d5ffebdbf5b79c8ca988db5434`. Не менять.
- Ветка `refactor/project-structure` содержит историческую работу по архитектурному рефакторингу; PR #3 закрыт и был merged 2 декабря 2026. Не путать эту историческую ветку с текущей рабочей веткой `fix/refactor-stability`.
- Файлы `AGENTS.md` и `docs/AUDIT_PROGRESS.md` проверены и в текущей рабочей ветке. Они являются обязательной точкой восстановления между чатами; их нужно читать и обновлять, а не создавать заново.

### Уточнённая главная задача пользователя
Bendor-X уже работает. Цель — не переписывать всё приложение и не ограничиваться абстрактной оптимизацией. Нужно последовательно разбирать отдельные функциональные механизмы, проводить по каждому предметный аудит, показывать найденные реальные ошибки/недостатки, согласовывать исправления, затем реструктурировать соответствующий код в понятный модуль и проверять его.

Рабочий цикл:
`ВЫБРАТЬ МЕХАНИЗМ → ПРОСЛЕДИТЬ UI/API/DB И СВЯЗИ → НАЙТИ И ПОДТВЕРДИТЬ ПРОБЛЕМЫ → ОБЪЯСНИТЬ ПОЛЬЗОВАТЕЛЮ → СОГЛАСОВАТЬ → ИСПРАВИТЬ И РАЗДЕЛИТЬ КОД ПО ОТВЕТСТВЕННОСТИ → ДОБАВИТЬ ТЕСТЫ → ПРОВЕРИТЬ → COMMIT → ОБНОВИТЬ ЖУРНАЛ → СЛЕДУЮЩИЙ МЕХАНИЗМ.`

Примеры отдельных механизмов: жалобы, категории, рейтинг/голоса, сообщества, баннеры, платное продвижение/оплата, поддержка, уведомления. Примеры — не окончательный порядок; выбирать по карте проекта и текущим связям.

### Жёсткие ограничения
- Сохранять работающую функциональность и продуктовые правила.
- Не переписывать проект целиком и не перемещать файлы без проверки всех зависимостей.
- Не создавать резервные копии и вторые приложения.
- Не делать массовый перенос/merge в `main`; не деплоить production.
- Текущая рабочая ветка — `fix/refactor-stability`. Все дальнейшие изменения пока только в ней.
- CI не равен реальному запуску приложения. Раздельно фиксировать unit/build/typecheck/SQL/локальный запуск и реальные Telegram smoke/E2E проверки.
- До существенной переделки конкретного механизма показать пользователю подтверждённые находки и предложить план.

### Последние известные проверки
- Последний известный успешный CI для HEAD `17c32854f0c850310562ddddeaf2a292fdc9bf97`: run `47639007459`. Состав проверок и ограничение (без подтверждённого ручного Telegram E2E) описаны в предыдущих записях и должны перепроверяться по GitHub при возобновлении.
- Следующие действия после этого checkpoint: проверить актуальный HEAD и CI; затем составить/обновить карту функциональных модулей и выбрать один механизм для предметного аудита. Не продолжать случайные оптимизации, не связанные с выбранным механизмом.
- Реальное ручное тестирование deployed app/Telegram не считать выполненным, пока нет отдельного подтверждения.


## Контрольная точка — 6 декабря 2026: проверка и исправление повторной загрузки панели управления

### Восстановление GitHub и CI
- Проверена рабочая ветка `fix/refactor-stability`: HEAD до этого изменения — `09f6b0424c2aed0a9094b8aaaaa02bf20bfdda2e`.
- Проверена `main`: HEAD — `a6438bf3d46091d5ffebdbf5b79c8ca988db5434`; изменений в `main` не выполнялось.
- Сравнение `main...fix/refactor-stability` на момент проверки: ветка diverged, 1201 commit ahead и 198 behind. Не делать автоматический merge/rebase.
- PR #6 открыт как draft, но его head — `refactor/project-structure`, а base — `main`. Это не текущая рабочая ветка.
- GitHub Actions run `47642742032` для HEAD `09f6b0424c2aed0a9094b8aaaaa02bf20bfdda2e` завершился success: production build, unit tests, Deno Edge Function type-check, запуск локального Supabase, clean migration reset, pgTAP database tests и build output verification. Это не ручной Telegram E2E.

### Проверенный путь загрузки панели
- `src/features/app/useAppLifecycle.js` запускал `loadAdmin()` при каждом изменении `tab`, включая переходы на главную, каталог, рейтинг и профиль.
- Для staff-аккаунта `loadAdmin()` запускает три базовых API-запроса (`queue`, `stats`, `support_admin_list`), а для ролей с управлением сообществами и продвижением — дополнительные `admin_list` и `loadPromotionAdmin()`.
- Одновременно `src/features/app/AppScreenRenderer.jsx` при нажатии «Панель управления» из профиля вызывал `loadAdmin()` напрямую, а смена вкладки на `admin` запускала тот же loader в lifecycle effect. Это подтверждённый путь двойного запуска.
- История Git подтверждает, что lifecycle effect уже корректировался для transition-scoped поведения; исправление сохраняет вызов loader при потере staff-доступа (инвалидация незавершённых запросов), но ограничивает обычную загрузку экраном `admin`.
- `loadStaff` ранее был обычной функцией, созданной заново при каждом render. Он использовался в lifecycle effect без callback dependency. Переведён на `useCallback`, чтобы effect мог перечислять реальные зависимости без повторного запуска на каждом render.

### Изменения в этом этапе
- `useAppLifecycle.js`: обычная загрузка admin data выполняется при входе в `admin`; для не-staff аккаунта loader по-прежнему вызывается для инвалидирования старых запросов.
- `useStaffManagement.js`: `loadStaff` стабилизирован через `useCallback`.
- `AppScreenRenderer.jsx`: обработчик перехода из профиля теперь только меняет вкладку; загрузка централизована в lifecycle, устраняя второй параллельный вызов.
- Добавлен regression test `tests/app-lifecycle-admin-loading.test.js` на lifecycle gating, единый источник загрузки при навигации и стабильность callback.
- `docs/AUDIT.md`: добавлен AUDIT-019 с подтверждённой причиной и исправлением.

### Проверки и ограничения
- До изменений полный CI прошёл на `09f6b0424c2aed0a9094b8aaaaa02bf20bfdda2e`.
- После изменений обязательны новый unit run и полный CI на новом commit SHA; до их завершения этот этап имеет статус `ИСПРАВЛЕНО В РАБОЧЕЙ ВЕТКЕ, НУЖНА ПРОВЕРКА`.
- Ручная проверка в Telegram Mini App не выполнялась.
- `main`, production database, production deployment, Telegram webhook и продуктовые правила не изменялись.
- Следующий конкретный шаг: проверить результат CI нового HEAD; затем продолжить аудит остальных lifecycle effects и их callback dependencies, не меняя пользовательские сценарии.


## Контрольная точка — 6 декабря 2026: устранено дублирование загрузки каталога при навигации

### Проверенный путь
- `src/features/app/useAppRefresh.js` загружает публичный каталог при успешной проверке Telegram-доступа через `loadPublic()`.
- Одновременно `src/features/navigation/useSectionNavigation.js` при первом render с `tab === 'home'` запускал второй `loadPublic()`. Состояние вкладки по умолчанию — `home`.
- При вызове `openHome()` из другого раздела функция запускала `loadPublic()` напрямую, а смена `tab` на `home` повторно запускала тот же запрос из эффекта.
- `loadPublic()` выполняет три RPC: `tx_categories`, `tx_catalog` и `tx_media`, поэтому эти дубли создавали лишние сетевые обращения.

### Изменения
- Начальная загрузка остаётся в едином app refresh flow; navigation effect запоминает предыдущую вкладку и реагирует только на реальный переход в `home`.
- При переходе из другого раздела `openHome()` только сбрасывает фильтры и меняет вкладку; каталог загружается эффектом один раз.
- Если пользователь уже находится на `home` и повторно нажимает Home, прямое обновление сохраняется, потому что смены вкладки и соответствующего эффекта не будет.
- Ошибка прямого обновления в этом сценарии теперь обрабатывается через `notify`, а не остаётся необработанным Promise.
- `openCategories()` не менялся: он по-прежнему явно загружает каталог один раз при переходе в каталог.
- Добавлен `tests/section-navigation-load-once.test.js` на пропуск начального дубля, единичную загрузку при переходе и сохранение прямого обновления Home при повторном нажатии.

### Проверки и ограничения
- Предыдущий полный CI перед этим изменением: run `47643677768` на `4974a0bfbc85e2b07f55b30ddbf6ca2c5a403be5`, success.
- Новый CI после commit обязателен; до него статус этого изменения — `ИСПРАВЛЕНО В РАБОЧЕЙ ВЕТКЕ, НУЖНА ПРОВЕРКА`.
- Проверка не затрагивает бизнес-логику каталога, SQL RPC, голосование, подписку или права доступа.
- Реальный Telegram E2E не выполнялся. `main`, production database, deployment и Telegram webhook не менялись.


## Контрольная точка — 6 декабря 2026: единичная загрузка при поиске из верхней строки

- После устранения дубля в `openHome` найден ещё один путь той же причины: `AppHeader.submitSearch` всегда вызывал `loadPublic()` напрямую и одновременно менял вкладку на `home`. При отправке поиска с другой вкладки это запускало navigation effect и повторный набор RPC.
- `AppHeader` теперь получает текущую вкладку. Если пользователь уже на Home, поиск запускает loader напрямую; если пользователь на другом разделе, поиск меняет вкладку и передаёт единственную загрузку в navigation effect.
- Значение запроса, категория `all` и сортировка `top` сохраняются; поиск не меняет SQL-контракт.
- Добавлен regression case в `tests/section-navigation-load-once.test.js`, который проверяет wiring AppHeader и передачу вкладки из App.
- Предыдущий commit `c540ca45dfc5178cf3657b2c42fb0adfac83a72f` прошёл полный CI (run `47645571391`). Для текущего изменения нужен новый полный CI.


## Контрольная точка — 6 декабря 2026: нормализация поиска по Telegram username

### Подтверждённая проблема
- `CatalogPage.jsx` явно предлагает поиск каналов, чатов и `@username`.
- Клиент передаёт введённую строку в RPC `tx_catalog` без удаления ведущего `@`.
- Текущая SQL-функция использовала fuzzy `word_similarity` для username только при длине запроса от пяти символов, но не имела отдельного точного/частичного сравнения нормализованного username. Поэтому короткий username и обычный exact/substring поиск с ведущим `@` не гарантировались.
- Уже применённую миграцию `20261129152721_adaptive_community_search_word_matching.sql` не переписываем. Исправление оформлено отдельной forward migration.

### Изменения
- Новая миграция нормализует username query, удаляя один ведущий `@` и отдельно экранируя шаблон для ILIKE.
- `tx_catalog` теперь поддерживает точное совпадение username, частичное совпадение и fuzzy-сопоставление для более длинного запроса.
- Результаты с точным/частичным совпадением username получают приоритет в сортировке поиска.
- Существующее fuzzy-сопоставление названия, фильтрация `approved` и `deleted_at IS NULL`, категория, сортировки и лимит сохранены.
- Добавлен pgTAP тест для опечатки в названии, `@username`, частичного username и исключения hidden/soft-deleted записей.

### Проверки и ограничения
- Предыдущий полный CI run `47645927085` на HEAD `ca9f533d3cbbb5cafa0d803ce4504269af722a8a` завершился success.
- Новый CI обязателен для проверки forward migration на чистой локальной базе и pgTAP suite.
- Миграция не применялась к production; `main`, production database, deployment и Telegram webhook не менялись.


## Контрольная точка — 6 декабря 2026: сохранение актуального контракта tx_catalog

- CI run `47646240513` выявил ошибку на `supabase db reset --local`: `cannot change return type of existing function`. Это произошло потому, что migration `20261205080435_fix_telegram_bot_kind_validation.sql` уже удалила старую сигнатуру и создала `tx_catalog` с дополнительным OUT-полем `kind`; она также использует multi-category массив `category_ids`.
- Первый вариант новой migration был скопирован из более ранней версии функции и не включал `kind`/multi-category контракт. Это ошибка новой миграции, не дефект production и не ошибка pgTAP.
- Новая migration `20261206140000_fix_catalog_username_search.sql` обновлена так, чтобы сохранять актуальный return shape, выборку `kind`, фильтрацию по `category_ids`, действующие сортировки, security definer/search_path и grants; добавлены только username normalization/exact/substring/fuzzy matching.
- Migration reset в CI не завершился, pgTAP test не запускался. Требуется повторная полная проверка на новом commit.


## Контрольная точка — 6 декабря 2026: поиск по Telegram username проверен CI

- Исправленная migration `20261206140000_fix_catalog_username_search.sql` сохраняет актуальный контракт `tx_catalog`: дополнительное поле `kind`, фильтр по `category_ids`, публичный статус/soft-delete фильтры, существующие сортировки и ACL.
- CI run `47646510914` для code HEAD `fa69ecc87eb255a4dc93e2efd240377cb30d1634` завершился success по всем шагам.
- Clean local migration reset прошёл, включая новую migration. pgTAP завершился `All tests successful / Result: PASS`; файл `supabase/tests/catalog_search.test.sql` отмечен как `ok`.
- Четыре регрессионных сценария подтверждены: поиск по опечатке в названии, поиск с ведущим `@`, частичный username без `@`, исключение hidden и soft-deleted записей.
- Первый неуспешный run `47646240513` зафиксирован как история исправления миграции; его причина — несовпадающий return type старой копии `tx_catalog`. Исправление прошло на последующем полном run.
- Production, `main`, Telegram webhook и реальные данные не изменялись. Ручной Telegram E2E не выполнялся.


## Защищённая функциональность main — падающий снег (6 декабря 2026)

Пользователь отдельно попросил сохранить сезонный эффект падающих снежинок, добавленный в актуальную версию вечером 5 декабря. Это существующая функциональность, не часть рефакторинга и не задача на изменение дизайна.

Подтверждено по истории Git:
- `adbf84cbd63602af13bd19f4fca91b7280fb5970` — первоначальные стили праздничного оформления;
- `4d2a26e50d622227b10a5b72b852b39693d5b5dd` — замена новогоднего персонажа и гирлянды на снежинки;
- `9e09bb582f5d0de4e6873155266e67a361a3cc98` — оформление снежного overlay и шапочка в стартовом wordmark;
- `5edaed351fd2e794b64651fa41b25fc4913bc59c` — восстановление эффекта падающих снежинок.

В актуальной `main`:
- компонент: `src/components/HolidayEffects.jsx`;
- подключение: импорт в `src/App.jsx` и рендер `<HolidayEffects />` в корневом приложении;
- стили: блоки `.holiday-effects`, `.holiday-snow`, `.holiday-snowflake` и `@keyframes holiday-flake-fall` в `src/styles.css`;
- создаётся 30 SVG-снежинок с индивидуальными позициями, задержками, длительностью, размером, боковым дрейфом и вращением;
- overlay закреплён на весь экран, имеет `pointer-events: none` и `aria-hidden`, то есть не должен блокировать взаимодействие с приложением.

Важно: эти коммиты входят в историю `main` (сравнение `main` с `5edaed351fd2e794b64651fa41b25fc4913bc59c` показало, что `main` содержит этот commit и ещё два последующих). На момент первоначальной записи эффект отсутствовал в `fix/refactor-stability`. Это расхождение уже устранено отдельными небольшими изменениями непосредственно в рабочей ветке; исходная реализация main не переносилась целиком и монолитный `App.jsx` не заменялся.

Текущий рабочий HEAD: `cd8d09b689d863e5c9fcc918825a2c576c6c7303`; docs-only CI run `47646754055` завершился success. Сравнение `main...fix/refactor-stability`: 1209 commits ahead / 198 behind. `main` и production не изменялись.


## AUDIT-026 — сохранение аватара в старых заявках редактирования (6 декабря 2026)

### Найденный дефект
Существующая защита legacy payload уже сохраняла `website_url`, если старой заявке не хватало этого поля. Но `avatar_path` обновлялся без проверки наличия ключа: при одобрении старой заявки, созданной до добавления avatar_path в payload, прежний аватар мог быть сброшен в NULL.

### Исправление
- Добавлена forward migration `20261206171000_preserve_legacy_community_avatar_on_edit.sql`.
- При одобрении редакции отсутствие ключа `avatar_path` теперь сохраняет текущее значение из community row.
- Явный `avatar_path: null` по-прежнему удаляет аватар; непустое значение по-прежнему устанавливает новый путь.
- Проверка категорий, website_url, блокировки строк, роли модератора, статусы заявки и уведомления сохранены без изменения контракта RPC.
- Добавлен `supabase/tests/community_edit_legacy_avatar.test.sql`: проверяет одобрение legacy payload без avatar_path с сохранением прежнего аватара, а также явное удаление аватара через JSON null.

### Проверка
- Добавлены migration и pgTAP regression test в `fix/refactor-stability`.
- Первый CI run `47653975950` выявил конфликт версии миграции: номер `20261206170000` уже занят миграцией website_url. Имя новой миграции исправлено на `20261206171000`; также обновлён устаревший frontend test, который проверял старую форму выражения website_url. Повторный полный CI требуется после последнего изменения.
- Production, `main`, production database, Telegram webhook и deployment не менялись. Ручной Telegram E2E не выполнялся.

### Следующий шаг
После CI проверить clean migration reset и полный pgTAP suite. Затем продолжить аудит конкурентной модерации: два одновременных решения по одной revision и конфликт с параллельным изменением community. Не применять миграции к production.


### Исправление CI AUDIT-026
- Устранён конфликт уникальной версии миграции: новый файл использует timestamp `20261206171000`, поскольку `20261206170000` уже занят существующей миграцией website URL.
- Первый запуск `47653975950` прошёл build, 177 unit tests и Deno type-check; остановился на старте локального Supabase после сообщения Docker registry rate limit и затем обнаружил дублирующую версию migration. SQL suite не запускался.
- Обновлён устаревший тест `tests/moderation-website-preview.test.js`: он теперь проверяет фактическую защиту `hasOwnProperty`, сохраняющую различие между отсутствующим ключом и явным null.
- Новый полный CI завершился успешно; итог см. ниже. Production не затрагивался.


### Итоговая проверка AUDIT-026
- GitHub Actions run `47654263909` для актуального HEAD завершился success.
- Production build success; 177/177 unit tests; Deno type-check success.
- Локальный Supabase успешно запущен, все migrations применены к чистой базе.
- pgTAP: `community_edit_legacy_avatar.test.sql ... ok`, `community_edit_review_category_guard.test.sql ... ok`; весь SQL suite завершился `All tests successful / Result: PASS`.
- Build output verification success.
- Исправление аватара подтверждено тестом: отсутствующий ключ сохраняет старый путь, явный JSON null удаляет его.
- Production, `main`, production database, Telegram webhook и deployment не менялись.


### Проверка защиты от повторного решения и административного конфликта
- Расширен `supabase/tests/community_edit_legacy_avatar.test.sql` до 6 проверок.
- Добавлена проверка: административное редактирование отклоняется с `TX409`, пока у сообщества есть ожидающая owner revision.
- Добавлена проверка: повторное одобрение уже обработанной revision отклоняется с `TX006`.
- GitHub Actions run `47654578156` завершился success: build success, 177/177 unit tests, Deno type-check success, clean migration reset success, новый тест `community_edit_legacy_avatar.test.sql ... ok`, полный pgTAP suite `All tests successful / Result: PASS`, build output verification success.
- Эти проверки подтверждают сериализацию конфликтующих операций и защиту от повторного применения. Отдельный тест с двумя одновременно работающими DB-сессиями ещё не выполнялся; это остаётся отдельным concurrency stress test.
- Production, `main`, production database, Telegram webhook и deployment не менялись.

## Контрольная точка — восстановление снежного overlay (6 декабря 2026)

- Эффект восстановлен в `fix/refactor-stability` без замены монолитного приложения и без изменения механики «Удиви меня».
- Компонент: `src/components/common/HolidayEffects.jsx`; подключение: импорт и рендер внутри `.app-shell` в `src/app/App.jsx`; стили: `src/styles/13-holiday-effects.css`, импортированы из `src/styles/index.css`.
- Коммиты: `fbd53437266f86bc0b6ca859d370e309cf64f0b7` (компонент), `730ea83796004d45adeaa15c1b9061008c6411d4` (CSS), `7c9195356efa53cb17067f97d4aa8c2574ff572b` (подключение), `09594332f72eb6da92ba76ca5ef08f6ffccabbe4` (импорт CSS).
- Полный CI run `47656495997` завершился `success`. Успешны production build, unit tests, Deno type-check, запуск локального Supabase, применение всех migrations к чистой локальной БД, database regression tests и build output verification.
- CI относится только к тестовой локальной базе. Это не проверка реального Telegram E2E и не нагрузочный тест конкурентных DB-сессий.
- Сверка `main...fix/refactor-stability`: diverged, 1306 commits ahead / 198 behind. Это не основание для merge; интеграция требует отдельного выборочного плана.
- `main`, production deployment, production database и Telegram webhook не изменялись.

### Подтверждённая проблема

- `tx_admin_delete_with_reason` переводит сообщество в архив (`status = 'deleted'`, `deleted_at = now()`), не закрывая связанные pending reports.
- `tx_report_queue_page` в `20261206130000_moderation_queue_keyset_pagination.sql` соединяет reports с communities, но не фильтрует `c.deleted_at`.
- `tx_resolve_report` в актуальной цепочке миграций отклоняет обработку, если `v_community.deleted_at is not null`.
- Следствие: жалоба на архивированное сообщество остаётся pending и показывается модератору, но решение по ней завершается `TX006`. Это подтверждённое несоответствие очереди и обработчика.

### Предлагаемое исправление

- Сохранить саму жалобу и её pending status: не удалять историю и не подменять решение модератора.
- Исключить архивированные сообщества из `tx_report_queue_page` условием `c.deleted_at is null`, по аналогии с очередями заявок и редакций. После восстановления сообщества pending жалоба снова появится в очереди.
- Добавить pgTAP regression test: pending report остаётся в базе, не попадает в очередь во время архивации, снова появляется после восстановления; проверить, что обычные pending reports продолжают возвращаться.

### Статус

- Исправление пока не внесено: для новой forward migration требуется `supabase migration new` и локальный Supabase CLI/checkout. В текущем рабочем окружении CLI и Docker отсутствуют, а доступ к GitHub из локального shell недоступен. Не создавал migration filename вручную и не изменял старые migrations.
- До появления корректной локальной среды не запускать миграции на production и не обходить этот процесс GitHub-only правкой SQL.
- `main`, production database, Telegram webhook и deployment не изменялись.

## AUDIT-028 — верхняя граница ID в курсоре очереди

- `readQueueCursor` ранее принимал любую строку из 1–19 цифр. Верхняя часть такого диапазона больше `9223372036854775807`, то есть максимума PostgreSQL `bigint`; передача такого cursor ID в RPC могла завершиться ошибкой преобразования на стороне БД.
- Добавлена серверная проверка `BigInt(id) > 9223372036854775807n` до передачи курсора в SQL. Формат ID по-прежнему ограничен положительным целым без ведущих нулей.
- В `tests/moderation-report-queue-pagination.test.js` добавлена проверка наличия верхней границы.
- Первый CI run `47657878376` выявил ошибку в самом новом тестовом regex (проверка искала лишние обратные слеши); production build прошёл, unit tests остановили pipeline. Regex исправлен отдельным коммитом `5504bb8c8bfff8214ce70614a4256c9ffe8947b6`.
- Повторный CI run `47657951811` был отменён во время запуска локального Supabase после следующего push. Полный CI run `47658092709` для HEAD `f077dc2335c493b4f11006ab8ea2f5641c885719` завершился `success`: build, unit tests, Deno type-check, запуск локального Supabase, применение всех migrations к чистой БД, database regression tests и проверка build output прошли. Это подтверждает CI для указанного HEAD; ручной Telegram E2E и реальный concurrency stress test не выполнялись.


## AUDIT-029 — возможный deadlock resolve report ↔ permanent purge

- Read-only запрос к production PostgreSQL подтвердил FK `community_reports.community_id → communities.id ON DELETE CASCADE`; `reporter_tid` также использует CASCADE, а `resolved_by` — SET NULL. Никакие production данные или настройки не менялись.
- В текущих production/branch определениях `tx_admin_purge_with_reason` блокирует community, затем физически удаляет её; cascade затрагивает reports. `tx_resolve_report` блокирует report, затем community.
- При одновременном resolve и permanent purge одного archived community возможен deadlock: resolve держит report и ждёт community, purge держит community и ждёт report через cascade. PostgreSQL отменит одну транзакцию. Это потенциальный риск по доказанному порядку блокировок, но не наблюдавшийся инцидент; двухсессионный concurrency test не запускался.
- Permanent purge закономерно удаляет связанные reports через FK cascade; пока считаем это следствием физического окончательного удаления, не меняем retention semantics без отдельного продуктового решения.
- Предлагаемое направление: унифицировать порядок блокировок в `tx_resolve_report` как community → report с повторной проверкой статуса жалобы после получения блокировок; добавить локальный concurrency regression test против purge. Не реализовывать без штатного локального Supabase CLI/DB среды.
- `main`, production database, deployment и Telegram webhook не изменялись.


### AUDIT-027 — уточнение после проверки archive/restore и соседних очередей

- Прочитана migration `20261130055406_community_archive_restore_and_permanent_purge.sql`: soft archive ставит `deleted_at`, restore возвращает `status='approved'` и `deleted_at=null`; обе операции сохраняют существующие reports.
- Сопоставлены все три актуальных keyset RPC: `tx_queue_page` уже фильтрует `m.deleted_at is null`; `tx_edit_queue_page` уже фильтрует `c.deleted_at is null`; только `tx_report_queue_page` пропускает архивные communities. API handler не добавляет дополнительной фильтрации.
- Существующая migration `20261205180000_hide_archived_community_edits_from_queue.sql` уже реализует аналогичную семантику для pending owner edits: запись сохраняется, скрывается на время архива и снова доступна после restore.
- Уточнённый минимальный SQL diff: добавить `and c.deleted_at is null` только в WHERE CTE `page` функции `tx_report_queue_page`. Не менять report status, выдаваемый JSON, cursor ordering, лимит, остальные queue streams или purge behavior.
- Тест-план pgTAP: две pending жалобы на разных сообществах; архивировать первое, проверить сохранение первой жалобы pending и отсутствие её в очереди, при этом вторая остаётся видимой; восстановить первое и проверить, что обе жалобы снова видны.
- Исполнение заблокировано отсутствием Supabase CLI/Docker и локального checkout в текущем окружении. По правилам Supabase migration нельзя создавать с выдуманным именем через GitHub API; требуется `supabase migration new`, затем clean local migration reset и pgTAP. Поэтому код пока не менялся.
- Production, `main`, production database, Telegram webhook и deployment не менялись.

## AUDIT-030 — статическая проверка жизненного цикла Telegram Stars (6 декабря 2026)

### Что уже просмотрено — не повторять без новых изменений или конкретного сигнала

- `supabase/migrations/20261202084205_durable_promotion_payment_ledger.sql`: структура private ledger/events/outbox, перенос старых платежей, RPC создания заказа, фиксации invoice failure, обработки successful payment, выдачи/завершения возврата и outbox, grants/REVOKE.
- `supabase/migrations/20261205080440_harden_telegram_stars_payment_ledger.sql`: дополнительное ужесточение платёжного ledger; просмотрено в рамках текущего прохода.
- `supabase/functions/bot-webhook/payments.ts`: pre-checkout validation, продление резерва слота, settlement, idempotency/conflicting charge handling, refund claim/reconciliation через Telegram Star history, outbox delivery и повторные попытки.
- `supabase/functions/promotion-maintenance/index.ts`: POST-only maintenance endpoint, проверка timestamp/HMAC signature и вызов refund/outbox workers.
- `supabase/migrations/20261130142012_create_five_slot_promotion_carousel.sql`, `20261130142206_secure_promotion_slot_trigger_search_path.sql`, `20261130153027_allow_custom_promotion_durations.sql`, `20261130160101_order_promotion_slots_for_admin_banner.sql`: назначение/освобождение пяти слотов, приоритет admin slot №4, preemption и возврат вытеснённого admin banner.
- `supabase/migrations/20261202084249_audit_admin_promotion_removal.sql`: атомарные admin create/update/remove RPC и audit log.
- `supabase/tests/telegram_stars_payments.test.sql`: существующий pgTAP набор сценариев activation, duplicate/conflicting charge, amount mismatch, expired order/refund, slot reuse, unavailable community, invoice failure, refund/outbox transitions и ACL.

### Результат текущего прохода

- Статический просмотр не подтвердил конкретный новый дефект в проверенных сценариях; изменение кода не выполнялось.
- Подтверждённые тестовые сценарии в существующем pgTAP файле перечислены выше. Полный CI run `47660199608` ранее завершился success и включал `telegram_stars_payments.test.sql ... ok`; это подтверждает тесты на том CI code HEAD, но не заменяет ручной Telegram Stars E2E и не является проверкой реальных конкурентных сессий.
- Не проверялись реальный платёж/возврат в Telegram, доставка уведомлений в живые чаты, maintenance invocation из внешнего scheduler, а также нагрузочные гонки одновременного checkout/slot preemption/refund claims.
- Это статический аудит указанных файлов и сценариев, а не заявление о полном подтверждении платёжной системы в production.

### Следующая точка аудита

Продолжать с соседнего домена, не перечитывая перечисленные выше файлы повторно. Возвращаться к AUDIT-030 только при изменении этих файлов, новом CI regression, конкретной жалобе или отдельном разрешении на E2E/concurrency тестирование.

Production, `main`, production database, Telegram webhook и deployment не изменялись.
