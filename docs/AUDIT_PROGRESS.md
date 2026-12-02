# Bendor-X — журнал полного аудита и рефакторинга

Обновлено: 1 декабря 2026

## Рабочая база

- Репозиторий: `TendorX/BendorX`
- Production-ветка: `main`
- Проверяемая ветка: `refactor/project-structure`
- Pull request: [#3 — Рефакторинг архитектуры Bendor-X](https://github.com/TendorX/BendorX/pull/3)
- Проверяемый commit: `47ee3e15c1c413d1d882a77a6a7980435045e3c3`
- База `main` на момент сверки: ``86f78ddfa766448fd4675824e3e6960be007ef08`

Изменения в этой ветке не опубликованы. `main`, production deployment и production database не изменялись.

## Общий статус

Аудит и рефакторинг продолжаются. Структурная декомпозиция уже выполнена в рабочей ветке, но это **не означает, что все новые модули и все бизнес-сценарии полностью проверены**. Текущая задача — независимо проверить корректность переноса логики из монолитных файлов в новые модули, проверить API/SQL и закрыть пробелы тестирования.

## Карта работ

| Область | Статус | Примечание |
|---|---|---|
| Инвентаризация репозитория и стека | Проверено | React 18, Vite, Supabase Edge Functions/Postgres, Telegram Bot API/WebApp |
| Frontend — разбиение монолитного App | Структурно выполнено; логический аудит в работе | Проверяется сохранение поведения в новых hooks/components |
| Frontend — навигация и жизненный цикл | Частично проверено | Сверены ключевые lifecycle hooks с исходным App; нужен полный сценарный проход |
| Frontend — сообщества, каталог, поиск, голосование, избранное | В работе | Нужны проверки цепочек UI → API → RPC и регрессионные сценарии |
| Frontend — модерация, поддержка, профиль, уведомления | Не завершено | Проверить переходы, состояния загрузки, ошибки и права |
| Frontend — реклама и платежный UI | Не завершено | Сохранить действующие пользовательские сценарии и контракты |
| CSS и визуальная регрессия | Частично проверено | Разбиение файлов сравнивалось по содержимому; визуальный E2E в Telegram не выполнен |
| API routing и handlers | Маршрутизация всех 51 actions сверена; логический аудит в работе | Проверить авторизацию, валидацию и RPC-контракты по каждому домену |
| Telegram initData / bot webhook | Частично проверено | Проверяется корректность auth и соответствие webhook-конфигурации |
| SQL-функции, RLS, ACL, SECURITY DEFINER | Частично проверено; обнаружен migration drift | В production есть rate-limit table/functions/triggers, отсутствующие в tracked migrations; см. AUDIT-004 |
| История SQL migrations | Локальная чистая установка проверена; production ledger ранее сверялся read-only | Не применять production migrations; отдельно проверять legacy-файлы и порядок |
| Платежи, ledger, refunds, outbox | Частично проверено | Не менять подтверждённо работающую логику без доказанной причины |
| Storage и загрузка изображений | Частично проверено | Остались проверки валидации содержимого и очистки orphan-файлов |
| Тесты и CI | Проверки текущего head прошли | См. результаты ниже; реальные Telegram E2E не выполнялись |
| Production Telegram E2E | Не выполнено | Требуется ручная проверка в реальном Mini App и с реальным ботом |

## Проверки текущего commit

GitHub Actions run `46715130069` для commit `47ee3e15c1c413d1d882a77a6a7980435045e3c3` завершился успешно.

Подтверждены шаги:
- production build;
- unit tests;
- type-check Supabase Edge Functions;
- запуск локального Supabase;
- применение всех миграций к чистой локальной базе;
- проверка build output.

Это не подтверждает поведение в реальном Telegram и не означает, что production изменялся. Production migrations не запускались.

## Текущие замечания аудита

### AUDIT-001 — неиспользуемая настройка Telegram webhook

В `supabase/functions/api/index.ts` импортируется `ensureWelcomeWebhook`, а в `supabase/functions/_shared/telegram-auth.ts` функция экспортируется и тестируется. В проверенном API router найден импорт, но не найден вызов функции. Комментарий функции при этом говорит об автоматической настройке webhook при первом запросе главного администратора.

- Статус: требуется проверка ожидаемого поведения.
- Влияние: автоматическая настройка webhook из API, по-видимому, сейчас не запускается; текущая работа бота может при этом сохраняться за счёт ранее настроенной конфигурации.
- Решение: не добавлять автоматический вызов без отдельной проверки, поскольку `setWebhook` меняет конфигурацию Telegram Bot API. Проверить, должна ли эта настройка действительно выполняться из API или должна оставаться операционной процедурой.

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

- Последний подтверждённый участок: AUDIT-012 атомарное уведомление о решении по жалобе — runtime pgTAP прошёл на чистой локальной БД, CI run `46836565313` для commit `0850d70f5c9849c684beb863371f25fd0613afde` завершился success.
- Следующий SQL участок — support lifecycle. Добавлен `supabase/tests/support_workflows.test.sql` с 16 pgTAP assertions: создание обращения/первого сообщения, ответ сотрудника, resolved notification exactly-once, idempotency, reopen владельцем, ownership guard, пять активных обращений и отказ шестому. После двух итераций исправления quoting тест прошёл в CI run `46838073393` для commit `7f835a2162d918a2091f6e027fe6a3174ac423b6`; clean migrations и pgTAP step успешны.
- Выполнена реальная замена двух основных frontend data-flow файлов:
  - `src/features/app/useAppDataLoaders.js`: profile теперь загружается отдельно от optional edit history/support data через `Promise.allSettled`; сбой дополнительных данных не отменяет профиль. Данные moderation queue, stats и support admin также загружаются независимо.
  - `src/features/app/useAppRefresh.js`: проверка Telegram subscription отделена от загрузки каталога/профиля; ошибка optional promotions больше не должна блокировать приложение, а ошибка данных после подтверждённого доступа не превращает пользователя в «не подписан».
- Добавлены `tests/app-data-loader-isolation.test.js` и `tests/app-refresh-access-resilience.test.js`. Старый тест `app-refresh-access-reset.test.js` обновлён под формат многострочного dependency array. CI для промежуточного commit `96b64232fd310e62e1e87a807c4947fdfb4433ba` поймал только устаревшее regex-ожидание старого форматирования; тест обновлён в commit `8ba878af9bb3defa1a300ce518350881cc08ce1e`.
- Актуальный PR #3: open/draft/not merged; head `8ba878af9bb3defa1a300ce518350881cc08ce1e`; base `main` `86f78ddfa766448fd4675824e3e6960be007ef08`. CI runs `46838269628` и `46838277861` для актуального head на момент этой записи ещё in_progress. Для head `97c0658` предыдущий unit test failure связан с прежним regex в `app-refresh-access-reset.test.js`, не с runtime-кодом; исправление теста уже в head `8ba878a`. Не считать актуальный CI зелёным до финального результата обоих jobs.
- CI для code head `0057a6920b0ab6c5f51334512155b0e620889f23` завершился полностью успешно: run `46838472941` (push event) — production build, unit tests, Edge Functions type-check, local Supabase startup, clean migration reset, все pgTAP database regression tests и build output verification. Это включает новые frontend regression tests и 16 support SQL assertions. Дублирующий PR event для того же SHA ещё выполнялся, но успешный push run уже подтвердил полный pipeline.
- При запуске двух событий push + pull_request одновременно выявлена инфраструктурная гонка: оба запуска пытались поднять Supabase на `54322`, один завершился `address already in use`. В `.github/workflows/refactor-check.yml` добавлен concurrency group по ветке с отменой устаревшего запуска. Commit `67197feceaaa8f3bd9be2722d926ea9a71c1d380`; push run отменён ожидаемо, PR run `46838753469` выполняется один. Текущий PR head `67197feceaaa8f3bd9be2722d926ea9a71c1d380`; base `86f78ddfa766448fd4675824e3e6960be007ef08`.
- Следующий конкретный шаг: получить финальные результаты CI для `8ba878a`. Если unit и database regression tests зелёные, продолжить замену основного frontend lifecycle: открыть `src/features/app/useAppLifecycle.js`, сверить историю и эффекты с реальными callback dependencies, исправить подтверждённые stale-closure/повторные загрузки и добавить тесты. Затем проверить `src/app/App.jsx` как root coordinator и убрать оставшиеся чрезмерные prop bundles только там, где это не меняет порядок hooks и пользовательские сценарии.
- Отдельная SQL задача AUDIT-016: migration drift rate-limit объектов. Не менять продуктовые лимиты и не вводить глобальный потолок голосов; один пользователь — один голос на сообщество, разные пользователи могут голосовать без глобального cap. До создания migration filename использовать штатную команду Supabase CLI в доступном локальном checkout; production migrations не запускать.
- После frontend lifecycle продолжить полный SQL/RLS/ACL/SECURITY DEFINER, платежи/refunds/promotions, Storage и Telegram lifecycle. Платежи Telegram Stars и существующие бизнес-механики сохранять.
- Не выполнено: ручной Telegram E2E, полный frontend/API/SQL/payment/storage audit, merge в `main` и production deploy. Merge/deploy требуют отдельного прямого разрешения пользователя.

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


## Контрольная точка — продолжение после слияния PR #3 (2 декабря 2026)

- PR #3 успешно влит в `main`. Merge commit: `b6017a9d621d1ccf646574c324d022a2792d29be`. Проверка GitHub после merge подтвердила: `main` указывает на этот SHA, `src/App.jsx` экспортирует `src/app/App.jsx`, корневой координатор присутствует в main.
- CI run `46838877604` для исходного head PR `59a5b88cb5b956fa64a1f46442a28d757c414d9d` завершился success: production build, unit tests, Edge Functions type-check, local Supabase startup, clean migration reset, pgTAP database regression tests и build output verification.
- CI push run `46840186027` для merge commit `b6017a9d621d1ccf646574c324d022a2792d29be` также завершился success. Это подтверждает сборку и clean local migration/test pipeline для merge commit. Production deployment и production migrations не запускались.
- Продолжена read-only проверка AUDIT-016 непосредственно по production Supabase и коду `main`. Production project `jbqyndtrbqmvzghqihak` остаётся ACTIVE_HEALTHY. `list_migrations` показывает 41 применённую миграцию, и ни одна из них не создаёт `api_rate_limits`, `tx_rate_limit_consume`, `tx_limit_vote`, `tx_limit_favorite`.
- Production подтверждает действующую структуру `public.api_rate_limits`: владелец `postgres`; RLS включён, FORCE RLS выключен; единственный прямой ACL таблицы — у `postgres`; PK `(action_key, actor_tid)`; дополнительный индекс `window_started`; 45 строк на момент SELECT-проверки.
- Production функции:
  - `tx_rate_limit_consume(text,bigint,integer,integer)`: SECURITY DEFINER, владелец postgres, сейчас `search_path=public, pg_temp`, EXECUTE у postgres и service_role; атомарный UPSERT по PK, скользящее окно по `window_started`, превышение вызывает SQLSTATE `TX429`.
  - `tx_limit_vote()`: SECURITY DEFINER, владелец postgres, EXECUTE только postgres; BEFORE INSERT на `votes`; повторная запись того же пользователя/сообщества не расходует лимит при последовательной проверке; иначе фиксированный лимит 30 за 3600 секунд.
  - `tx_limit_favorite()`: SECURITY DEFINER, владелец postgres, EXECUTE только postgres; BEFORE INSERT OR DELETE на `favorites`; фиксированный лимит 60 операций за 3600 секунд.
  - Триггеры: `votes.trg_limit_vote`, `favorites.trg_limit_favorite`.
- Проверены API-вызовы через service-role RPC и обработка `TX429` в `supabase/functions/api/index.ts` (HTTP 429). Восемь endpoint/action лимитов, уже заданных в коде и не подлежащих изменению в рамках восстановления: `click` 60/час; `unvote` 20/час; `report_submit` 10/час; `promotion_invoice` 5/час; `upload` 10/час; `support_create` 5/час; `support_reply` 30/час; `telegram_preview` 30/час.
- Статус AUDIT-016 уточнён: это не только недостающая таблица — чистая tracked migration chain не содержит всей связки table + RPC + двух trigger functions + двух triggers. Поэтому чистая установка не воспроизводит production-защиту и восемь API endpoints, вызывающих RPC, могут получать внутреннюю ошибку до выполнения основного действия. Повторная активация отменённого голоса из `002_repair.sql` также зависит от отсутствующей RPC; триггерный rate limit избранного отсутствует на clean install.
- Существующая реализация API обрабатывает `TX429` корректно как 429; менять тексты, лимиты или поведение голосования не требуется. Зафиксированное продуктовое правило сохраняется: один активный голос пользователя на сообщество, без глобального потолка голосов разных пользователей.
- В текущем контейнере нет локального checkout репозитория и Supabase CLI; сетевой доступ к GitHub из контейнера недоступен (DNS resolution failure). Согласно Supabase skill, migration filename должен создаваться штатной командой `supabase migration new`, поэтому файл миграции вручную не создавался. Production проверялся только SELECT; никаких DDL/DML не выполнялось.
- Следующий конкретный шаг: получить доступный локальный checkout с Supabase CLI и штатно создать миграцию для AUDIT-016; затем добавить pgTAP tests для API consume window/429 rollback, vote insert trigger, favorite insert/delete triggers и ACL/RLS. После этого прогнать чистый `supabase db reset` и `supabase test db` в CI. Не применять миграцию к production без отдельного разрешения.
- Следующий независимый участок после AUDIT-016: проверить оставшиеся SECURITY DEFINER функции с `search_path=public, pg_temp`, затем перейти к Storage lifecycle и frontend lifecycle audit.
- Текущий `main`: `b6017a9d621d1ccf646574c324d022a2792d29be`. Production deployment, production database, Telegram webhook и production migrations не изменялись.


## Контрольная точка — lifecycle effects, 2 декабря 2026

- Актуальная база на начало этого этапа: `main` = `ee983d10f10f8f5436dc987b23c9a4b1d3472f9d`. PR #3 закрыт и merged; старые записи выше, где он указан как open/draft, исторические и superseded этой контрольной точкой.
- В `src/features/admin/useStaffManagement.js` функция `loadStaff` раньше создавалась заново на каждом рендере. Её нельзя было безопасно добавить в зависимости эффекта `useAppLifecycle`, не стабилизировав callback: это могло вызывать повторные загрузки на каждом рендере.
- В отдельной ветке `audit/lifecycle-effect-stability` `loadStaff` переведена на `useCallback` с зависимостями `api`, `initData`, `me?.role`, `setStaffLoading`, `setStaffMembers`. Административный effect в `useAppLifecycle` теперь явно отслеживает `loadAdmin`, `isStaff`, `loadStaff`, `notify`, `me?.role` и `tab`; полный объект `me` намеренно не добавлен, чтобы обновления несвязанных полей профиля не перезапускали загрузку админ-данных.
- Добавлен `tests/app-lifecycle-stability.test.js`, фиксирующий мемоизацию загрузчика и состав зависимостей эффекта.
- PR #4: https://github.com/TendorX/BendorX/pull/4, head `fbb3b3c73b9df997f9b12f81120f6bc7ba5d5065`, base `main` = `ee983d10f10f8f5436dc987b23c9a4b1d3472f9d`. PR открыт, не merged.
- CI run `46842133024` для head PR #4 завершился success: production build, unit tests, Edge Functions type-check, local Supabase startup, clean migration reset, pgTAP database regression tests и build output verification.
- Изменения не попали в `main`; GitHub Pages workflow не запускался. Production Supabase, production Telegram и production migrations не затрагивались.
- Дополнение к AUDIT-016: в production также существует orphan-функция `tx_limit_community_submit()` (SECURITY DEFINER, вызывает `tx_rate_limit_consume('submit', NEW.owner_tid, 5, 86400)`), но ни один действующий trigger её не вызывает. Не создавать для неё trigger при восстановлении migration chain: это добавило бы новый лимит на подачу сообществ и изменило бы production-поведение.
- Следующий конкретный шаг: продолжить frontend scenario/lifecycle audit; отдельно разблокировать AUDIT-016 получением локального checkout и Supabase CLI, затем создать migration только через `supabase migration new` и добавить runtime pgTAP coverage. Production migration не запускать без отдельного разрешения.
