# Аудит Telegram Stars и рекламных платежей

**Дата проверки:** 1 декабря 2026  
**Код:** `supabase/functions/bot-webhook/payments.ts`, `bot-webhook/index.ts`, API promotion handlers и миграция `20261201160000_durable_promotion_payment_ledger.sql` в ветке `refactor/project-structure`.  
**База:** production Supabase, только read-only запросы.

## Проверки заказа и оплаты

Создание счёта:
- ограничено пятью запросами в час на Telegram ID через постоянный rate limit;
- разрешает только сроки 1, 3 и 7 дней с фиксированными ценами 50, 120 и 250 Stars;
- проверяет, что сообщество принадлежит пользователю и опубликовано;
- создаёт заказ и независимую запись платёжного ledger со случайным `invoice_payload` одной транзакцией через `tx_promotion_payment_create`;
- резервирует рекламное место триггером PostgreSQL, который сериализует распределение слотов через advisory transaction lock;
- при ошибке Telegram `createInvoiceLink` переводит заказ в `failed`.

Pre-checkout проверяет формат payload, Telegram ID покупателя, валюту XTR, сумму, статус pending, срок действия, номер слота и то, что сообщество всё ещё принадлежит покупателю и опубликовано. После успешных проверок срок резерва продлевается на 24 часа условным UPDATE: запись должна всё ещё иметь статус `pending` и не быть просроченной. Только после успешного продления Telegram получает подтверждение pre-checkout. Это закрывает гонку, при которой фоновая очистка могла пометить заказ `failed` между подтверждением pre-checkout и доставкой `successful_payment`. Если очистка успела первой, условный UPDATE не найдёт строку, и оплата не будет подтверждена.

`successful_payment` передаёт данные в `tx_promotion_payment_success`. RPC сохраняет входящее событие и charge ID в независимом ledger, сверяет покупателя/сумму/валюту, блокирует заказ и сообщество и активирует только ещё действующий `pending`-резерв для опубликованного сообщества. Если резерв истёк, был отменён или сообщество больше недоступно, платёж фиксируется как `refund_pending`; несовпадение платёжных данных или повторное использование charge ID переводится в `review_required`. Повтор того же charge ID является no-op и не активирует размещение повторно.

## Критический сценарий: платёж получен, но заказ больше нельзя активировать

Сообщество может потерять статус `approved` после успешного pre-checkout, но до получения `successful_payment`. Теперь обработчик сохраняет charge ID и событие в ledger, переводит запись в `refund_pending` и не активирует рекламу. Затем очередь возвратов пытается выполнить безопасный возврат Stars; если исход нельзя однозначно подтвердить по ответу Telegram и истории транзакций, запись переводится в `refund_unknown` для ручной сверки. Аналогично обрабатываются истёкший или уже не `pending` заказ.

Дополнительный риск обнаружен в схеме БД: `promotions.community_id` ссылается на `communities.id` через `ON DELETE CASCADE`. При окончательном физическом удалении сообщества заказ на продвижение также удаляется. Если подтверждение успешной оплаты придёт после такого удаления, поиск заказа по `invoice_payload` ничего не вернёт. В этом случае текущий обработчик не сможет даже сопоставить платёж с удалённым заказом, чтобы запустить возврат.

В Bot API существует метод `refundStarPayment`, для которого нужен `telegram_payment_charge_id` и Telegram ID покупателя. Теперь ID сохраняется в независимом ledger до попытки активации. Если сообщество уже не опубликовано или заказ перестал быть `pending`, платёж не теряется вместе со строкой `promotions`; его состояние становится `refund_pending`.

Проверка production-схемы подтвердила `promotions_community_id_fkey ... ON DELETE CASCADE`. В `promotions` нет отдельной гарантированно сохраняемой платёжной записи; `invoice_payload` и `telegram_payment_charge_id` находятся в той же строке, что и резерв места. На момент первоначальной проверки production не имел независимого платёжного журнала, и идентификаторы оплаты жили в строке рекламного слота. Сейчас в production уже существуют private ledger/events/outbox tables, однако активные API/webhook ещё не используют durable-ledger RPC; это подтверждено повторной read-only проверкой 5 декабря.

### Реализация платёжного журнала в рабочей ветке и production migration drift

В рабочей ветке подготовлена миграция `20261201160000_durable_promotion_payment_ledger.sql` и переключён код создания/обработки платежей на серверные RPC. В production соответствующие private-таблицы и RPC уже существуют (2 ledger rows), но версия миграции `20261201160000` отсутствует в `schema_migrations`; RLS выключен, а deployed API/webhook всё ещё используют прямой INSERT/PATCH `public.promotions`. Поэтому веточный код не считается выпущенным и не должен включаться без согласованного reconciliation.

- `private.promotion_payment_ledger` не имеет FK на `communities` или `promotions`; историческая запись не исчезнет при каскадном удалении сообщества или рекламного размещения. Хранятся payload, покупатель, сумма, валюта, срок, snapshot названия/ссылки, charge ID, состояние оплаты и поля для будущего учёта возврата.
- `private.promotion_payment_events` сохраняет входящие `successful_payment` события, включая случаи, когда исходный ledger не найден, payload конфликтует или сумма/покупатель не совпадают.
- Создание строки `promotions` и соответствующей записи ledger выполняется одной транзакцией через `tx_promotion_payment_create`. Внутри RPC повторно проверяются владелец, статус сообщества, срок и фиксированная цена.
- `tx_promotion_payment_success` сначала фиксирует событие и charge ID в независимом ledger, затем блокирует и проверяет заказ/сообщество и либо активирует резерв, либо сохраняет `refund_pending` / `review_required`. Проверяется также срок резерва. Повтор того же charge ID не активирует рекламу второй раз.
- Схема `private` закрыта для `PUBLIC`, `anon`, `authenticated` и `service_role`; прямой доступ к таблицам ledger не выдаётся даже серверной роли. `service_role` получает только `EXECUTE` на публичные RPC, а чтение/запись private-таблиц выполняется владельцем SECURITY DEFINER-функций (роль `postgres`). В рабочей ветке API/webhook используют только эти RPC; deployed production API/webhook на момент повторной проверки ещё используют старый прямой путь.
- Миграция переносит текущие строки `promotions` в ledger до переключения новых записей, чтобы не потерять уже созданные счета.

**Контракт Telegram для следующего этапа:** официальный Bot API описывает `refundStarPayment(user_id, telegram_payment_charge_id)` как возврат успешного Stars-платежа с ответом `True` при успехе. `getStarTransactions` возвращает историю операций; у `StarTransaction` поле `id` совпадает с исходным `telegram_payment_charge_id`, а для исходящего возврата доступен `receiver` (в том числе тип `user`). Поэтому после timeout нельзя повторять refund вслепую: сначала нужно сверить историю и искать операцию с исходным ID и получателем-покупателем. Если проверка не даёт однозначного ответа, состояние остаётся на ручной сверке. Источники: [Telegram Bot API — refundStarPayment/getStarTransactions](https://core.telegram.org/bots/api#refundstarpayment), [StarTransaction](https://core.telegram.org/bots/api#startransaction).

**Что ещё не завершено:** активация расписания для Edge Function `promotion-maintenance`, ручной процесс разрешения `refund_unknown` и проверка миграции на полноценной копии production-схемы с учётом уже существующих объектов и migration ledger. Автоматический refund вызывается только один раз на первичном claim; при timeout/потере lease повторный вызов запрещён, выполняется сверка истории Telegram. Production migration ledger не содержит версии `20261201160000`; соответствующие объекты уже существуют, но RLS выключен.

Регрессионные тесты ledger добавлены в `tests/promotion-payment-ledger.test.js`. GitHub Actions успешно выполнил production build, все unit tests, Deno type-check Edge Functions и проверку production output на коммите `4f45d3f`. Это подтверждает сборку и статические/юнит проверки, но не заменяет сценарные интеграционные тесты. На 5 декабря точная обновлённая миграция и 14 pgTAP assertions дополнительно проверены на отдельном проекте с синтетической схемой; это не полноценная копия production и не подтверждает безопасный порядок `db push` при текущем migration drift. Перед production применением необходимы reconciliation migration ledger, SQL review и отдельное согласование. Production schema/ledger в рамках этой проверки не изменялись.

## Доставка уведомлений после активации

Уведомления покупателю и администратору теперь создаются в transactional outbox в той же транзакции, что и активация. Webhook забирает задания с lease и подтверждает доставку после успешного `sendMessage`; ошибки возвращают задание в очередь с backoff. Повторный платёжный webhook не создаёт повторные события и не активирует размещение заново.

Защищённая Edge Function `promotion-maintenance` уже подключает обработку очереди независимо от платёжных webhook, но её расписание пока не активировано. До включения расписания задание, оставшееся после последней неудачной отправки, будет ждать следующего успешного платёжного webhook или ручного запуска. Telegram `sendMessage` не имеет ключа идемпотентности, поэтому timeout между фактической отправкой и записью `sent` может привести к повторному уведомлению после истечения lease. Денежное состояние и активация от этого не повторяются.

## Конкурентное изменение административного размещения

Административное продление срока сначала читает активную запись, затем выполняет UPDATE с условием `status = active`. Ранее обработчик считал операцию успешной, если SQL не вернул ошибку, даже когда конкурентная очистка уже перевела размещение в `expired` и UPDATE затронул ноль строк. Теперь UPDATE возвращает ID изменённой записи; если строка не найдена, API отвечает HTTP 409 и просит обновить список. Это не позволяет интерфейсу сообщить об успешном продлении, которого фактически не произошло. Дополнительно UPDATE использует оптимистическую блокировку по ранее прочитанным `ends_at` и `duration_days`: если другой администратор успел изменить срок между чтением и записью, второй запрос получает HTTP 409 вместо перезаписи чужого изменения.

## Повторная установка секрета webhook

Дополнительно исправлена проверка конфигурации webhook в `_shared/telegram-auth.ts`. Раньше helper мог принять текущую конфигурацию за исправную по совпадению URL и `allowed_updates`, хотя Telegram не раскрывает через `getWebhookInfo` установленный `secret_token`. Теперь при первом вызове на тёплом экземпляре helper повторно применяет `setWebhook` с вычисленным секретом, нужными типами обновлений и `drop_pending_updates: false`. Это не сбрасывает ожидающие updates и не позволяет считать неизвестный секрет подтверждённым только по URL.

## Проверка webhook

Webhook проверяет заголовок `x-telegram-bot-api-secret-token` до обработки update. Неавторизованный запрос получает HTTP 401. Успешная обработка оплаты возвращает HTTP 200; необработанная ошибка возвращает 500, чтобы Telegram мог повторить доставку.

## Исправленные проверки рекламных операций

- Административные операции с рекламой повторно проверяют роль `admin`/`master_admin` и `profiles.banned` внутри RPC с блокировкой строки профиля; HTTP pre-check в handler оставлен только для раннего отказа. Регрессионные проверки: `tests/promotion-security.test.js`, `tests/promotion-admin-removal-audit.test.js`.
- Очистка просроченных активных и ожидающих размещений раньше игнорировала ошибки UPDATE. Если очистка не выполнялась, истёкшая запись могла продолжать резервировать рекламный слот. Добавлен общий `promotions-expiry.ts`: теперь ошибка очистки останавливает операции с рекламой с HTTP 500 вместо молчаливого продолжения. Очистка вызывается перед пользовательским списком/созданием счёта, а также перед административным списком, созданием и продлением размещения. Ошибки очистки размещений, чьё сообщество уже не опубликовано, также обрабатываются явно. Регрессионные проверки: `tests/promotion-expiry.test.js`.
- Подтверждение pre-checkout теперь продлевает срок заказа на 24 часа условным UPDATE до ответа Telegram `ok=true`. Это предотвращает истечение резерва в обычном окне между подтверждением платежа и webhook-уведомлением. Регрессионный тест: `tests/promotion-checkout.test.js`.

## Ограничения и безопасность изменений

Проверка production была только читающей. Миграции и production данные не изменялись. В production уже есть private ledger/outbox объекты, но deployed код не использует новый settlement flow. Изменения рабочей ветки требуют reconciliation migration history, отдельного согласования и полного комплекта deploy.

## Transactional outbox для уведомлений об оплате

Таблица `private.promotion_payment_outbox` хранит задания для покупателя и администратора. Они создаются в той же транзакции, в которой рекламное размещение становится активным; уникальный ключ события исключает повторное создание заданий при дублирующем webhook.

Webhook забирает задания через RPC с блокировкой `FOR UPDATE SKIP LOCKED` и временной lease. После успешного `sendMessage` задание помечается доставленным; при ошибке оно возвращается в очередь с увеличивающейся задержкой. Повторный платёжный update запускает drain очереди, но не активирует размещение повторно.

Ограничение: отдельный планировщик фоновой обработки пока не подключён. Если последняя доставка завершилась ошибкой и новых webhook не будет, задание останется в очереди до следующего webhook или ручного запуска. У Telegram `sendMessage` нет ключа идемпотентности, поэтому timeout после фактической отправки, но до отметки `sent`, может привести к повторному сообщению после истечения lease (at-least-once). Денежная операция и активация от этого не повторяются.

## Безопасная обработка возврата Telegram Stars

Добавлена очередь возвратов в независимый payment ledger. Первичный claim переводит только `refund_pending` в `refund_in_progress` и увеличивает счётчик попыток. Если lease истёк, повторный claim помечается как recovery-only: обработчик не вызывает `refundStarPayment` повторно, а сначала сверяет историю операций.

После подтверждённого ответа Telegram `true` платёж помечается `refunded`. Если исход запроса неопределённый или процесс упал во время обработки, вызывается `getStarTransactions` с пагинацией по 100 записей (до 10 000). Возврат подтверждается только при совпадении исходного charge ID и получателя-покупателя. Если история не даёт однозначного результата, состояние переводится в `refund_unknown`; автоматического повторного возврата нет. Подтверждённый возврат создаёт уведомление покупателю в том же outbox. При повторной доставке `successful_payment`, пока ledger уже находится в `refund_in_progress`, webhook повторно вызывает обработчик очереди: активная lease не позволяет забрать платёж повторно, а просроченная lease допускает только сверку истории, без повторного вызова `refundStarPayment`.

Telegram Bot API подтверждает, что `refundStarPayment` принимает Telegram ID пользователя и исходный charge ID, а `getStarTransactions` поддерживает offset/limit до 100. В `StarTransaction` ID возврата совпадает с ID исходной оплаты, а `receiver` описывает получателя исходящей транзакции. Источник: [официальная документация Telegram Bot API](https://core.telegram.org/bots/api#getstartransactions), [StarTransaction и TransactionPartnerUser](https://core.telegram.org/bots/api#startransaction).

## Плановая обработка очередей

В PR добавлен Edge Function `promotion-maintenance`. Он запускает обработку возвратов и outbox независимо от входящих платёжных webhook. Для вызова используется HMAC-SHA256 подпись тела и timestamp с окном в 5 минут; в HTTP-заголовках передаётся только подпись, а не сам maintenance secret. Для функции отключена платформенная JWT-проверка, поэтому Supabase gateway получает publishable key в `apikey`, а сам обработчик проверяет HMAC.

**Планировщик пока не активирован.** Read-only инвентаризация production показала, что `pg_cron` и `pg_net` доступны, но не установлены; Vault уже установлен. Не включать расширения и не создавать расписание без отдельного согласования. После deploy функции и установки Edge Function secret `BENDORX_MAINTENANCE_SECRET` нужно сохранить project URL, publishable key и тот же maintenance secret в Vault, включить `pg_cron`/`pg_net` и создать минутное задание:

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create these Vault secrets once, using the actual project URL,
-- publishable key, and the same random value configured as
-- BENDORX_MAINTENANCE_SECRET in Edge Function secrets.
SELECT vault.create_secret('https://jbqyndtrbqmvzghqihak.supabase.co', 'bendorx_project_url');
SELECT vault.create_secret('<SUPABASE_PUBLISHABLE_KEY>', 'bendorx_publishable_key');
SELECT vault.create_secret('<BENDORX_MAINTENANCE_SECRET>', 'bendorx_maintenance_secret');

SELECT cron.schedule(
  'bendorx-promotion-maintenance',
  '* * * * *',
  $job$
  WITH cfg AS (
    SELECT
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'bendorx_project_url') AS project_url,
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'bendorx_publishable_key') AS publishable_key,
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'bendorx_maintenance_secret') AS maintenance_secret,
      extract(epoch FROM clock_timestamp())::bigint::text AS ts,
      '{}'::text AS body
  )
  SELECT net.http_post(
    url := cfg.project_url || '/functions/v1/promotion-maintenance',
    body := cfg.body::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', cfg.publishable_key,
      'x-bendorx-timestamp', cfg.ts,
      'x-bendorx-signature', encode(
        extensions.hmac(
          convert_to(cfg.ts || '.' || cfg.body, 'UTF8'),
          convert_to(cfg.maintenance_secret, 'UTF8'),
          'sha256'
        ),
        'hex'
      )
    ),
    timeout_milliseconds := 10000
  ) AS request_id
  FROM cfg;
  $job$
);
```

Если Vault secret уже существует, обновить его через Vault UI/API вместо повторного `create_secret`. Проверять выполнение через `cron.job_run_details` и ответы `net._http_response`. Планировщик не является частью автоматического выпуска PR; пока расширения не включены и расписание не создано, очередь продолжает запускаться при успешных платёжных webhook.

## Проверка соответствия сообщества платному баннеру

Покупатель выбирает только своё сообщество со статусом `approved`; форма не предлагает архивные записи. API повторно проверяет владельца и статус до создания счёта, а транзакционный RPC проверяет `owner_tid`, `status = 'approved'` и `deleted_at IS NULL`. При получении `successful_payment` эти условия проверяются ещё раз перед активацией. Поэтому модерация, снятие публикации или удаление сообщества между созданием счёта и оплатой не позволяют вывести его в баннер: платёж переводится в очередь возврата, а реклама не активируется.

Публичная выдача рекламных мест дополнительно действует fail-closed: запись без связанного сообщества, с неутверждённым статусом или с `deleted_at` переводится в `expired` и не возвращается клиенту. Клиентский carousel также отображает только связанное сообщество со статусом `approved` и без даты удаления; прежний fallback на произвольные `channel_title/channel_link` удалён. Это защищает от старых или неконсистентных строк, не прошедших новую проверку.

## Порядок блокировок при оплате

Платёжный settlement блокирует строку сообщества до блокировки связанного рекламного размещения. Это соответствует направлению внешнего ключа и каскадного удаления (`communities` → `promotions`) и предотвращает цикл блокировок, когда оплата и удаление сообщества выполняются одновременно. Если удаление завершилось первым, settlement увидит отсутствующее размещение/сообщество и переведёт платёж в `refund_pending`; если settlement получил блокировку первым, удаление дождётся завершения транзакции. Регрессионная проверка порядка блокировок добавлена в `tests/promotion-payment-ledger.test.js`.


### Сверка существующих заказов перед миграцией

Read-only сверка production на 5 декабря 2026 подтвердила: `public.promotions` содержит 2 записи, `private.promotion_payment_ledger` — 2, `private.promotion_payment_events` — 0, `private.promotion_payment_outbox` — 0. Схема `private` и три платёжные таблицы уже существуют в production; прежнее утверждение об их отсутствии устарело. У таблиц нет прямых SELECT-привилегий у `anon`, `authenticated` и `service_role`; у этих ролей также нет USAGE на `private`. `service_role` имеет EXECUTE на платёжные RPC, а `anon`/`authenticated` — нет. При этом RLS на трёх private-таблицах пока выключен; обновлённая PR-миграция включает RLS без политик и отзывает прямые табличные привилегии. Проверка выполнялась только чтением, production не изменялся.


## Атомарный аудит административных рекламных операций

В текущем PR административное создание, изменение срока и удаление размещения переведены на отдельные SQL RPC. Каждая операция в одной транзакции:
- блокирует профиль администратора и повторно проверяет роль `admin` / `master_admin` и отсутствие бана;
- блокирует изменяемое сообщество или размещение, где это требуется;
- выполняет изменение рекламной записи;
- добавляет событие в `public.audit_log` с Telegram ID администратора и деталями операции.

Для изменения срока сохранена оптимистическая проверка ранее прочитанных `duration_days` и `ends_at`: при конкурентном изменении второй запрос получает `TX409`, а не перезаписывает первый. Удаление сохраняет в аудите данные рекламной записи, включая исходный Telegram charge ID; независимый payment ledger при удалении строки `promotions` остаётся нетронутым. Уведомление в закрытый Telegram-чат остаётся дополнительным каналом, а не единственным следом операции.

Эти RPC находятся в миграции `20261202000000_audit_admin_promotion_removal.sql` и пока существуют только в ветке PR. Они не применялись к production.


## Контрольная точка — 5 декабря 2026

- Отдельный проект Supabase `BendorX-audit` (ID `kdxsysnmyukqqfksbovp`) использовался только для синтетической схемы и тестовых данных; production-строки, реальные Telegram ID, charge ID, секреты и webhook-конфигурация не копировались. После проверки проект поставлен на паузу, чтобы не держать тестовую среду активной.
- На тестовом проекте ранее применялась объединённая версия миграции из ветки, содержащая базовый ledger и hardening patch; `supabase/tests/telegram_stars_payments.test.sql` прошёл все 14 pgTAP assertions. После восстановления исторической миграции `20261202084205_durable_promotion_payment_ledger.sql` и выделения hardening в отдельный forward-only patch необходимо повторить тест на финальном разделённом порядке. Тестовый проект пока на паузе.
- Сценарии покрывают создание заказа, активацию, повторный successful_payment, конфликт charge ID, несовпадение суммы, истёкший резерв, недоступное сообщество, немедленное освобождение и повторное использование слота, возврат Stars, outbox lease/retry, RLS и ACL.
- Во время интеграционной проверки исправлен edge case: если успешная оплата пришла после истечения резерва или после потери сообществом статуса approved, строка `promotions` теперь переводится в `failed` до возврата платежа. Это немедленно освобождает рекламное место, не удаляя независимую запись ledger.
- Историческая миграция `20261202084205_durable_promotion_payment_ledger.sql` восстановлена побайтно по production migration ledger. Hardening — RLS для трёх private-таблиц без политик, отзыв прямых table grants и освобождение слота при refund — подготовлен отдельно в `supabase/patches/harden_telegram_stars_payment_ledger.sql`; он ещё не стал migration-файлом, ожидает генерации имени через Supabase CLI.
- Проверка migration ledger production: среди версий `20261201160000`, `20261204165000`, `20261204165147` записана только `20261204165147`. Следовательно, существующие private payment tables/functions не имеют соответствующей записи о миграции `20261201160000`; это отдельный migration drift. Не запускать `db push` вслепую: до production выпуска нужно проверить порядок применения пропущенной старой миграции и reconcile ledger на отдельной среде.
- Read-only проверка активного production deployment: `api` версии 137 и `bot-webhook` версии 9. Текущий production API всё ещё создаёт заказ прямым INSERT в `public.promotions`; production webhook подтверждает оплату прямым PATCH этой таблицы. Эти deployed функции пока не вызывают durable-ledger RPC из рабочей ветки. `promotion-maintenance` в production не развёрнута; `pg_cron` и `pg_net` в production не установлены, расписание не создано.
- Следовательно, durable-ledger flow остаётся изменением рабочей ветки и не включён в production. Не выполнять deploy, не применять миграцию и не менять Telegram webhook без отдельного согласования. Для выпуска потребуется согласованный комплект: миграция, API, bot-webhook, maintenance function, secret `BENDORX_MAINTENANCE_SECRET` и внешний/планировочный запуск.
- GitHub Actions run `47492039381` на промежуточном commit `4a0c60e` прошёл build, но поймал ошибку экранирования regex в статическом тесте (89/90 unit tests passed). Исправление теста внесено в commit `84ed1f508848136b39a854a2f038c3764aab50d7`; повторный CI для этого SHA пока не подтверждён. Отдельный pgTAP прогон на `BendorX-audit` прошёл полностью.

- Временный workflow `.github/workflows/_temp-migration-bootstrap.yml` подготовлен для CLI-генерации timestamp после production head и переноса двух branch-only миграций (`add_bot_stars_category`, `fix_telegram_bot_kind_validation`) вместе с payment hardening. Автоматический push trigger не стартовал; workflow ждёт ручного запуска через GitHub Actions. Он прогонит build/unit/Deno и миграции с pgTAP на локальной эфемерной Supabase в runner, но не подключается к удалённому проекту и не меняет production.
