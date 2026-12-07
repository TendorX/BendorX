# Bendor-X — единый журнал работы ИИ

> **Единственная точка восстановления контекста между чатами.**
> При каждом новом обращении к репозиторию открой корневой `AGENTS.md`, затем только этот файл. Не перечитывай все аудиты и техническую документацию целиком. Сначала сверяй актуальную ветку и продолжай с блока «Текущая точка».

Обновлено: 6 декабря 2026

## Текущая точка — 6 декабря 2026

- Репозиторий: `TendorX/BendorX`.
- Рабочая ветка: `fix/refactor-stability`.
- Branch HEAD перед этой записью: `c2318cf4a6f9fab2657d3b492f4a7aededaee4c9`; эта запись открывает следующий участок.
- Последний кодовый commit Storage hardening: `19203241ccce6754aa13181a01d7f7adda32608d`.
- GitHub Actions run `47672761326` завершился `completed / success` для актуального code state `19203241ccce6754aa13181a01d7f7adda32608d` (журнал-only commit `aa616c8` поверх него): frontend production build success; unit tests **186 passed / 0 failed**; Deno Edge Function type-check success; Supabase локально запущен; все migrations применены к чистой локальной БД; AUDIT-029 concurrency regression success (`no 40P01`, purge committed, concurrent resolve returned TX006); database regression `Result: PASS`; build output verification success. Предыдущий run `47672548974` не прошёл только из-за занятого host port `54322`; повторный run `47672761326` прошёл полностью.
- **Storage admin avatar validation — ИСПРАВЛЕНО И ПРОВЕРЕНО.** Административное редактирование теперь проверяет существование нового загруженного объекта до RPC; существующие аватары владельцев под другим TID и явное удаление сохранены.
- **Storage lifecycle — ПРОВЕРЕНО (серверная валидация реализована).** Новые community avatars хранятся без срока истечения — до явного окончательного удаления администрацией. Архивирование и восстановление сохраняют фотографию. Age-based cleanup, orphan candidate table, cron/worker и автоматическое удаление rejected/failed uploads не добавлялись. Новый helper `supabase/functions/_shared/community-avatar.ts` проверяет фактический Storage download, размер Blob `1..8 MiB`, MIME `image/jpeg` (если Storage его сообщает) и обязательную JPEG signature `FF D8 FF`. Validator вызывается до `tx_submit_multi_complete`, `tx_submit_community_edit_with_changes`, `tx_admin_edit_community`; неизменённые owner/admin legacy paths не скачиваются повторно. Permanent purge продолжает удалять avatar, который вернул SQL после физического удаления community row; archive/delete-to-trash не удаляет. Остаточный риск: текущий purge Storage remove — best-effort и при ошибке только логирует, durable retry не добавлен; failed submit/rejected edit/старые замены могут оставлять неиспользуемые объекты, которые не будут автоматически удаляться.
- Текущая карта потоков и lifecycle findings записаны ниже в разделах Storage-аудита. Проверены community submit/edit/admin edit, Telegram profile/chat photo cache, community purge/archive и promotion references. Legacy channel_avatar_path writer в текущей ветке не подтверждён; не удалять legacy код/данные по догадке.
- Последний завершённый участок: Storage hardening — серверная JPEG-валидация прошла полный CI; бессрочное хранение до явного admin purge сохранено.
- Последний завершённый участок: promotion banner lifecycle — проверен статически; активного дефекта не подтверждено. `channel_avatar_path` — legacy/dead path, не трогать без новых данных.
- Последний завершённый участок: promo-post publishing — проверен статически; серверные права и очистка текста подтверждены, подтверждённого дефекта нет. Остались риски возможного дубля при сетевой неопределённости и отсутствие action-specific rate limit; бизнес-пороги не выдумывать.
- Последний завершённый участок: connected-chat registration lifecycle — статически проверены webhook upsert, allowed_updates, stale status handling и live permission rechecks; подтверждённого дефекта нет. Остались риски: нет update_id guard для потенциально out-of-order webhook delivery; `added_by_tid` перезаписывается последним actor и не читается; нет dedicated server tests для handler.
- Текущий участок: category-subscription lifecycle — В РАБОТЕ. Проверить создание/обновление подписок, сериализацию concurrent saves, права доступа, notification claims/delivery и отсутствие дублей; не менять категории/UX и не отправлять реальные уведомления. Проверить, как Telegram webhook записывает/обновляет `bot_connected_chats`, как обрабатывается удаление бота/изменение прав/переименование чата, какие stale rows могут оставаться и как это влияет на picker/publish. Не отправлять реальные сообщения и не менять webhook/production.
- `category-subscriptions.ts`: read path filters `category_subscriptions` by authenticated `tid`; save normalizes positive safe integer IDs, deduplicates, limits each type to 50, then calls `tx_save_category_subscriptions`. SQL save function locks the profile row `FOR UPDATE`, validates that selected community IDs are active non-bot categories and bot IDs are active `bot-*` categories, then replaces both sets in one transaction. `20261205140000_serialize_category_subscription_saves.sql` adds profile-row serialization to prevent concurrent DELETE/INSERT interleaving. Notification worker `category-subscription-notifications.ts` validates target community approved/not archived, gathers category subscribers, deduplicates recipient TIDs, batches 20 and claims deliveries via `tx_claim_category_notification_deliveries`; details/finish path still under review.
- Frontend `CategorySubscriptionsPage.jsx` review found two candidate UX/data-loss races: (1) GET failure only shows a toast and clears `loading`; the page then renders empty selections and leaves Save enabled, so a user can overwrite existing subscriptions with empty arrays without ever loading them. (2) category toggles remain enabled while `saving=true`; if user changes selection during in-flight save, success toast describes the earlier snapshot while UI shows newer unsaved state. Need inspect categories active filter and tests before confirming/fixing. No code changes yet.
- Подтверждённые причины: `useCatalogData.loadPublic()` загружает категории через `tx_categories`, а `006_multi_categories.sql` возвращает только `categories.active=true`. При этом `category_subscriptions_get` возвращает все сохранённые IDs без проверки active/slug; `CategorySubscriptionsPage` отображает только категории из активного списка. `tx_save_category_subscriptions` отклоняет inactive или wrong-type IDs. Поэтому устаревшая подписка на деактивированную/перемещённую категорию остаётся в state невидимой и блокирует любое сохранение; пользователь не может снять её в UI. Это подтверждённый latent bug при деактивации/переклассификации категории.
- Перед правкой прочитаны `docs/AI_CHANGE_PROTOCOL.md`, `docs/PROJECT_OVERVIEW.md`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_MAP.md`, `.github/instructions/frontend.instructions.md`; текущий branch HEAD: `5d958cecbf2b37f731035fac251bd228d329b857`. Назначение: подписки — полная замена набора по пользователю; SQL profile-row lock сериализует конкурирующие сохранения, strict active/type validation не допускает невалидные категории. Минимальный план без schema/business-rule changes: (1) GET через существующий `tx_categories()` отфильтрует сохранённые IDs до активных категорий правильного slug/type; (2) UI покажет безопасное состояние при GET failure и заблокирует Save; (3) отключит tabs/category toggles во время save и защитит handlers программными guard; (4) если active category list пуст/не загружен, Save также заблокирован. Зона: `category-subscriptions.ts`, `CategorySubscriptionsPage.jsx`, новые source-contract tests. Не менять SQL RPC, profile lock, max 50, тексты уведомлений, категории, дизайн и delivery claims. Регрессии: GET success/inactive/wrong-type IDs, GET failure не может вызвать save, categories list unavailable не может вызвать save, controls disabled during save, existing empty-success state и max 50. Rollback — revert только этих файлов; миграции/production data не затрагиваются.
- Реализация category subscription safety: `category-subscriptions.ts` GET теперь использует существующий `tx_categories()` (ID→slug map явно типизирован как `[number, string]`) и возвращает только active IDs с корректным `bot-*`/community type; `CategorySubscriptionsPage.jsx` добавляет loadError fail-closed state, блокирует Save при ошибке загрузки/пустом каталоге, блокирует tabs/items во время save и защищает handlers через `canEdit`. Строгий SQL validation/profile lock и notification pipeline не изменялись. Добавлен `tests/category-subscriptions-safety.test.js`; проверки ещё не запускались.
- Code commits: `74ffee0c0a64e0b8b19ab26b921683871eabf34f` (handler/UI/tests/log) and `e80d2b9b91b34d482095269e2289761e44f6a8d5` (explicit tuple typing + log). Full GitHub Actions run `47675545150` on `e80d2b9` completed `success`: frontend production build; **190 unit tests passed / 0 failed**; Deno Edge Function type-check; Supabase local startup; all migrations applied to clean local DB; AUDIT-029 concurrency regression passed (no 40P01, purge committed, concurrent resolve TX006); DB regression `Result: PASS`; build output verification passed. No SQL migration or production data change.
- UI data-loss bug подтверждён: GET failure leaves arrays empty, `loading=false`, Save enabled; saving then calls full-replacement RPC with empty arrays and silently removes all existing subscriptions. Toggle-during-save also confirmed: category buttons aren't disabled by `saving`, so success toast can appear while newer unsaved state is displayed. План исправления: GET handler фильтрует IDs по активным категориям и соответствующему slug/content_type; UI tracks loadError and prevents save until successful load; disable tabs/category toggles during save. SQL save validation remains strict. No SQL/schema change.
- Notification claim design: `category_notification_deliveries` primary key `(community_id, tid)`; migration `20261205160000` adds `pending/sent`, `claimed_at`, `claim_token`, nullable `sent_at`. `tx_claim_category_notification_deliveries` atomically inserts new pending claims or reclaims only pending rows older than 15 minutes; sent/fresh pending rows are not returned. Sender finalizes only when claim token still matches; failed sends delete only that invocation's pending claim, allowing a future attempt. This is an at-least-once best-effort flow, not a transactional Telegram send.
- Call-site audit: notifications are sent after both immediate admin submission (`community-submission-create.ts` when SQL returns `status=approved`) and normal moderation approval (`moderation-application.ts` after `tx_moderate`). Profile edit approvals (`moderation-edit.ts`) do not send “new community” notifications, as expected. Both active call sites use the same shared helper; no API-index duplicate implementation exists.
- Webhook registry writer: `bot-webhook/index.ts` принимает `update.my_chat_member` и передаёт в `chats.ts::handleMyChatMember`; тот upsert-ит `bot_connected_chats` по `chat_id`, записывая title, username, chat_type, `bot_status`, `added_by_tid`, `updated_at`. Статусы `creator/administrator/member/restricted/left/kicked` разрешены schema. Row не удаляется при выходе бота, а сохраняется со статусом left/kicked; picker фильтрует только `administrator`. Это безопасно с точки зрения stale rows: и picker, и publish дополнительно перепроверяют реальные Telegram права через `getChatMember`. Следующий шаг — проверить allowed_updates/webhook config, `dbRequest` failure/retry, readers `added_by_tid` и tests.
- `ensureWelcomeWebhook` в `telegram-auth.ts` явно задаёт `allowed_updates: ["message", "pre_checkout_query", "my_chat_member"]`, `drop_pending_updates:false` и секретный токен; `telegram-webhook-config.test.js` проверяет повторное применение secret и локальную проверку header до чтения JSON. `dbRequest` при ошибке PostgREST бросает исключение; webhook возвращает 500, что позволяет Telegram повторить update. Upsert по `chat_id` идемпотентен для повторной доставки одного и того же события.
- `bot_connected_chats` schema: `chat_id` PK, chat title/username/type, bot status, `added_by_tid`, `updated_at`; RLS enabled, anon/authenticated revoked, service_role only. Branch code search shows `added_by_tid` has only one writer in `chats.ts` and no reader; the handler overwrites it on every membership update with the actor who made that latest change, not necessarily the original adder. Since no reader/behavior depends on it, this is stale/ambiguous metadata rather than an active defect; don't change without product use. Tests found: `telegram-webhook-config.test.js` covers secret/allowed webhook config; `connected-community-list-request-race.test.js` and `promo-post-request-race.test.js` cover client request races; no dedicated server-side `handleMyChatMember` or connected-chat permission test exists.
- Проверен promo-post call graph: `usePromoPostActions.js` вызывает `my_connected_communities` и `publish_promo_post`; `connected-chats.ts` заново проверяет owner/approved/non-archived community, connected chat, свежие Telegram admin statuses пользователя и бота, и `can_post_messages` для каналов, затем вызывает Telegram `sendMessage`. Frontend использует локальный in-flight guard и request sequence guard. Следующий шаг: изучить server-side rate limits, полный текст нормализации, response/timeout handling, отсутствие durable idempotency и тестовое покрытие; никаких реальных сообщений не отправлять.
- API router подтверждает общий лимит `api_global` 120 запросов/мин на Telegram TID; отдельного action-specific лимита для `publish_promo_post` в `connected-chats.ts` нет (в отличие от `promotion_invoice` 5/час). Нет server-side request key, DB record/outbox или duplicate suppression для публикации; Telegram `sendMessage` вызывается напрямую. Frontend guard предотвращает повторный tap в одном экземпляре, но не является защитой от повторных запросов/потери ответа. Это risk/possible abuse vector, но rate limit threshold и exactly-once semantics — продуктовые решения, без утверждённой нормы не менять.
- Проверены полный server publish flow и API error mapping: Telegram `sendMessage` fetch не обёрнут отдельным retry/idempotency layer; сетевое исключение попадает в общий API catch и возвращает HTTP 500 `Внутренняя ошибка сервера`, после чего frontend снимает in-flight lock и оставляет пользователю возможность повторить отправку. Если Telegram принял сообщение, но ответ потерялся, повтор потенциально создаст дубликат. Это подтверждённый retry-risk, не воспроизводимый дефект. `publish_promo_post` тестируется только косвенно через frontend `promo-post-request-race.test.js` (3 теста на stale responses/in-flight duplicate guard); отдельного server handler test на ownership, Telegram rights, text sanitization и send failures не найдено.
- Проверена архивация: `tx_admin_delete_with_reason` выставляет `status='deleted'` и `deleted_at=now()`, поэтому promo-post handler `.eq('status','approved')` исключает архивные community; owner-only фильтр и текущая роль Telegram проверяются заново перед отправкой. Текст нормализуется (line endings/control/bidi/zero-width/whitespace), ограничивается 3000 символами и минимум 20 символами; Telegram channel additionally requires `can_post_messages=true` unless bot is creator. Риск rate limit/idempotency остаётся единственным выявленным улучшением, но менять пороги/добавлять schema без бизнес-правила не стал.
- Проверены branch handlers: `promotions-admin.ts` (RPC writers `tx_admin_create_promotion`, `tx_admin_update_promotion`, `tx_admin_remove_promotion`; admin list reads `promotions` with joined `communities.avatar_path`; remove handler deletes `channel_avatar_path` from `community-media` after RPC); `promotions-public.ts` (active banner reads `channel_avatar_path` and joined community `avatar_path`, marks invalid community promotions `expired`, invoice creates payment via `tx_promotion_payment_create`); `promotions-expiry.ts` (active rows with elapsed `ends_at` → `expired`; pending orders past `expires_at` → `failed`). Эти три handlers не загружают сами promotion avatar objects; точный writer `channel_avatar_path` пока не установлен.
- Проверены ключевые migrations: `001_init.sql` создаёт `promotions.channel_avatar_path` как nullable legacy column; `20261202084205_durable_promotion_payment_ledger.sql` создаёт pending promotion и ledger, а payment success активирует существующую запись; в показанных create/update RPC нет установки `channel_avatar_path`. `20261202084249_audit_admin_promotion_removal.sql` заменяет admin create/update/remove RPC; remove возвращает `channel_avatar_path` в JSON после удаления строки, handler удаляет этот путь из Storage. `20261130142012` управляет слотами и сроками, `20261130154900`/`20261130160101` — временное вытеснение и возврат admin-баннера; явной записи avatar path там не найдено. Гипотеза на данный момент: `channel_avatar_path` — неиспользуемое legacy поле; до полного поиска по всем branch migrations/frontend это не считать подтверждённым.
- Найден frontend uploader: `src/features/promotions/usePromotionManagement.js` вызывает общий `api('upload_url')`, загружает `avatarBlob` в `community-media` и сохраняет `signed.path` в `promotionAvatarPath`. Это подтверждает реальный пользовательский upload flow; нужно проследить, где `promotionAvatarPath` используется дальше и передаётся ли в RPC. `channel_avatar_path` может быть загружен, но не записан в promotions — проверка сейчас не завершена.
- Default-branch code search дал два указателя, которые обязательно сверяются с рабочей веткой: `src/hooks/useHomeData.js` читает `promotion.channel_avatar_path` и подставляет его как `avatar_path` в home slide; `src/App.jsx` хранит `promotionAvatarPath`. Это означает, что поле имеет реального reader в UI, несмотря на отсутствие writer в просмотренных promotion RPC. Требуется проверить эти два файла в `fix/refactor-stability` и найти фактическую передачу пути/другой writer прежде чем делать вывод о dangling upload.
- Проверка рабочей ветки уточнила различие: `src/hooks/useHomeData.js` из default branch отсутствует на `fix/refactor-stability`; текущая витрина собрана в `src/features/catalog/useCatalogViewData.js` и строит слайды из `promotion.community`, то есть из `communities.avatar_path`, а не из `promotions.channel_avatar_path`. `promotions-public.ts` выбирает `channel_avatar_path`, но UI в этой ветке его не отображает. `src/features/promotions/PromotionModals.jsx` содержит только выбор уже опубликованного community и оплату Stars; preview/upload UI отсутствует. `usePromotionManagement.js` всё ещё содержит `loadPromotionPreview` с загрузкой аватара и `setPromotionAvatarPath`, но state path нигде не читается в текущем frontend; это выглядит как недоступный legacy flow и потенциальный orphan upload, если функцию вызывают из какого-либо внешнего caller. Проверить return/call graph и API route `telegram_preview`/`upload_url` перед классификацией.
- Текущий frontend call graph: `usePromotionManagement.js` экспортирует `fetchPromotionTelegramInfo`, но `PromotionModals.jsx` не принимает/не вызывает его и не имеет preview/upload controls; `appModalProps.js` передаёт в `PromotionModals` только `promotionCommunityId`, срок и `startPromotionPurchase`. `useAppFeatureActions.js` передаёт в hook только setters `setPromotionPreview`, `setPromotionAvatarPath`; state `promotionAvatarPath` не читается в текущем modal props. В проверенных `appScreenProps.js`, `appViewProps.js`, `AppHeader.jsx`, `AppStatusOverlays.jsx`, `AppScreenRenderer.jsx` нет caller. Предварительный вывод: preview uploader не доступен из текущего UI, path не используется, поэтому его Storage upload — dead/unattached flow; ещё проверить остальные feature files и migrations.
- Проверен staff UI `src/features/admin/AdminPromotionsSection.jsx`: административная витрина и composer используют только `row.community.avatar_path`/community title, выбирают опубликованное сообщество из `adminItems`, не предлагают независимый channel preview/upload. Значит, `channel_avatar_path` в текущей рабочей ветке не является активным путём отображения. `src/features/catalog/useCatalogViewData.js` также формирует пользовательские slides только из `promotion.community`; поле channel_avatar_path не попадает в карточку.
- Slot lifecycle SQL checked: `assign_promotion_slot` serializes allocation with `pg_advisory_xact_lock(72931042)`, keeps admin manual banners in slot 4, prioritizes paid slots 1/2/3/5, and only displaces an opted-in active admin banner in slot 4 when all five slots are full. `restore_preempted_promotion` restores the displaced banner after the replacement promotion is deleted or transitions pending/active → expired/failed, extending its end time by the displacement interval; later migration `20261130160101` tightens the original trigger to slot-4-only displacement. Payment success migration `20261205080440` locks community before promotion and sets pending to failed/refund_pending if expired or community no longer eligible; triggers release slots/restore admin banner. No confirmed defect from static review so far.
- Promotion lifecycle итог: public purchase flow (`promotion_invoice` → `tx_promotion_payment_create` → Telegram Stars settlement) может продвигать только собственное approved, неархивное community; admin manual flow также выбирает existing approved community. Public banner и admin dashboard используют `promotion.community.avatar_path`, а не `channel_avatar_path`. `channel_avatar_path` создан как nullable legacy column в `001_init.sql`; текущие promotion RPC не записывают его, только `tx_admin_remove_promotion` возвращает значение, а API handler при наличии удаляет объект. В current branch нет UI reader для этого поля. Preview/upload function `fetchPromotionTelegramInfo` загружает `avatar_data` через `upload_url`, но не возвращает путь ни в API/RPC; `promotionAvatarPath` не читается; preview UI не подключён к текущему `PromotionModals`. Классификация: legacy/dead code + orphan-upload risk если функция когда-либо будет вызвана; **не подтверждён активный production defect**, код/колонку/legacy данные не удалять без отдельного решения. Остаточный риск: `channel_avatar_path` Storage removal — best-effort и без reference scan; legacy DB values/внешних writers не проверялись (production DB не трогали).
- Admin create/update/remove RPCs serialize authorization and audit in one SQL transaction; tests assert this. Promotion expiry is run before public/admin listing and before new invoice/create/update operations; `restore_preempted_promotion` restores slot-4 admin banner after paid replacement finishes. Payment ledger is durable/idempotent, persists charge events before eligibility checks, queues buyer/admin notifications and refund processing. No confirmed defect found in static review; no promotion code changes were made. Existing full CI run `47672761326` remains the latest verified success (186 unit tests, Deno type-check, clean local migrations, AUDIT-029 concurrency regression, DB regression PASS).
- Ожидаемые файлы: `supabase/functions/api/handlers/promotions-admin.ts`, `promotions-public.ts`, `promotions-expiry.ts`, соответствующие RPC migrations, frontend promotion components/hooks и тесты. Критерии: полный call graph для create/update/remove/expire, media path writers/readers, permissions/SQL atomicity, regression tests. Не трогать production/hosted Storage, main, deployment. server-side bytes не читаются. В соседнем Telegram chat-photo cache уже есть JPEG SOI byte check, который можно использовать как локальный образец, но пользовательский avatar flow отдельный. Tracked bucket migration ограничивает `community-media` JPEG и 8 MiB; реальные hosted settings в этой сессии не запрашивались. Предлагаемый cleanup только для `a/{tid}/{uuid}.jpg`, не затрагивая `profiles/`, `telegram-chats/` и legacy `channel_avatar_path`. Без удаления файлов, Storage mutations, production queries, SQL/schema changes и UI изменений до подтверждения детального плана. Следующий шаг: после решения владельца определить все DB RPC writers и реализовать общий byte validator + tracked-candidate cleanup с DB lock/claim, live reference scan и grace period.
- Решение владельца от 6 декабря: «Хранение пока администрация не удалит»; подтверждено «да всё делаем». Семидневный grace period и фоновое автоматическое удаление исключены из объёма работ.
- Начата точечная инвентаризация Storage reference lifecycle.
- Проверены на `fix/refactor-stability`: `storage.ts` (генерация `a/{tid}/{uuid}.jpg` signed upload URL, rate limit 10/час); `community-submission-create.ts` (проверка пути + `Storage.list`, затем `tx_submit_multi_complete`); `community-submission-edits.ts` (изменённый путь проверяется через `Storage.list`, затем `tx_submit_community_edit_with_changes`); `community-admin-profile.ts` (новый admin avatar проверяется через `Storage.list`, затем `tx_admin_edit_community`). Во всех трёх writer handlers байты объекта не читаются — подтверждение необходимости server-side byte validation. Уточнение: несколько migration paths, найденных в `main` search (`20261204082900...`, `20261204084500...`, `20261204090000...`), отсутствуют в `fix/refactor-stability`; не считать main search доказательством наличия SQL в рабочей ветке. Нужна инвентаризация actual branch migrations/RPC source прежде чем менять SQL. Поиск в GitHub code search выполняется только по default branch `main`, поэтому его результаты используются как указатели, не как доказательство состояния рабочей ветки; каждый файл и SQL RPC сверять через `fetch_file` с `ref=fix/refactor-stability`. Первые указатели: `tx_submit_multi_complete`, `tx_submit_community_edit_with_changes`, `tx_admin_edit_community`, permanent purge handler; предстоит подтвердить определения/вызовы и всех readers на рабочей ветке.
- Через GitHub Contents API с `ref=fix/refactor-stability` получен реальный список migrations (в отличие от main-only code search). Подтверждены branch-файлы `20261202084243_atomic_community_submission.sql`, `20261202084236_atomic_admin_community_edit.sql`, `20261202084239_atomic_community_edit_submission_report.sql`, `20261129153257_community_profile_edit_moderation.sql`, `20261130055406_community_archive_restore_and_permanent_purge.sql`, `20261206171000_preserve_legacy_community_avatar_on_edit.sql`. Следующий проход — definitions/callers/readers и конкретный purge handler; пока без изменений логики.
- SQL подтверждает: `tx_submit_multi_complete` — единственный актуальный submit writer в `20261202084243_atomic_community_submission.sql`; старый `tx_submit_multi` — wrapper с `NULL` avatar. Owner edit writer `tx_submit_community_edit_with_changes` записывает путь в `community_edit_revisions.payload`; approval через `tx_review_community_edit` копирует его в `communities.avatar_path`, rejection оставляет revision payload исторически. Admin edit writer `tx_admin_edit_community` напрямую обновляет `communities.avatar_path`. Архив (`tx_admin_delete_with_reason`) сохраняет строку и avatar; restore также сохраняет; permanent purge (`tx_admin_purge_with_reason`) возвращает прежний `avatar_path`, затем удаляет community row. API `community-admin-status.ts` уже удаляет именно этот объект после успешного purge. Promotion removal удаляет `channel_avatar_path` — отдельное legacy-поле, не смешивать с community avatar.
- Подтверждена текущая семантика хранения: `admin_delete` архивирует/скрывает сообщество и не удаляет медиа; `admin_purge` разрешён только для уже архивного сообщества, после успешного `tx_admin_purge_with_reason` handler удаляет возвращённый `avatar_path` из `community-media`. `tx_review_community_edit` применяет avatar только при approval; rejection оставляет путь только в revision payload, а purge community удаляет связанные revisions через FK cascade. `promotions-admin.ts` удаляет `channel_avatar_path` при удалении рекламного размещения — отдельный legacy объект, не менять.
- **Уточнённый объём реализации после решения владельца:** (1) общий серверный validator для нового community JPEG: Storage download, Blob size `1..8 MiB`, JPEG SOI bytes `FF D8 FF`; вызвать перед тремя SQL writers: submit, owner edit (только новый путь), admin edit (только новый путь; неизменённый старый avatar не перепроверять). (2) автоматический orphan cleanup / candidate table / scheduler / age-based deletion — **НЕ реализовывать**. Явное permanent purge остаётся единственной точкой удаления community avatar; архив и восстановление сохраняют файл. Promotion legacy cleanup не трогать. Изменения: новый `_shared/community-avatar.ts`, три handlers, тест `community-avatar-validation.test.js`, обновление существующих storage tests и этот журнал. Проверки: unit tests, Deno type-check, полный CI; без production/hosted Storage операций.
- Три падения unit tests локализованы по GitHub Actions log. Решение по admin edit: оставить только read-only lookup `communities.avatar_path`, необходимый для того, чтобы не скачивать/не перепроверять неизменённый legacy avatar; SQL RPC по-прежнему единственный writer/audit transaction. Существующий architecture test скорректирован: read-only lookup допускается, прямые INSERT/UPDATE/DELETE и чтение `profiles`/`audit_log` по-прежнему запрещены. `api-action-routing.test.js` обновлён с `.list()` на новый byte validator; собственный тест исправлен — он проверяет путь через regex, а не несуществующий `avatar.split()` в submit flow. CI run `47672242005` запущен для lint-only commit `89b120dfa11bbca54efa99cd2ec1bfe31631197e`; проверяется отдельно, ожидаются те же три тестовых failure, поскольку test corrections ещё не были в нём.
- Последующие CI `47672242005` (commit `89b120d`) и `47672348020` (commit `5998af1`) также завершились failure до test correction; оба запускали старую версию тестов и не являются проверкой исправленного набора. Test corrections сохранены в commit `f1886329e1bdaf35ca65b8615bee987889e45755`; для запуска нового CI требуется code-path change, так как текущий workflow path filter не запускается только от тестовой/документационной правки. Добавлена дополнительная проверка MIME type `image/jpeg`, если Storage Blob его сообщает; сигнатура байтов остаётся обязательной и определяющей. Следующий commit запускает свежий CI с обновлёнными тестами.
- Реализация серверной проверки JPEG начата в этом наборе изменений: новый общий helper `supabase/functions/_shared/community-avatar.ts` проверяет Storage download, фактический размер Blob `1..8 MiB` и сигнатуру `FF D8 FF`; handlers submit/owner edit/admin edit вызывают его до SQL RPC только для новых путей. В admin edit добавлена загрузка текущего `avatar_path`, чтобы не перепроверять неизменённый старый объект. Добавлены отдельные unit source-contract tests и обновлён `community-edit-avatar-storage.test.js`. Автоматический cleanup, SQL migration, cron/worker и Storage deletion beyond existing explicit purge отсутствуют намеренно. Проверки запущены: CI run `47672204183` на commit `118a9447eaeb9e279e6b0436c0eaf11f3765e7e2` завершился `failure`: build success, unit tests `183 passed / 3 failed`; Deno type-check и DB steps были skipped из-за падения unit tests. Три точные причины: (1) `admin-community-edit-atomic.test.js` запрещает прямой read `.from("communities")` в handler; (2) `api-action-routing.test.js` ожидает старый `.list()` вызов для submit; (3) новый тест `community-avatar-validation.test.js` проверяет неверную/избыточную деталь `avatar.split`. Следующий шаг: пересмотреть admin current-path lookup без нарушения SQL ownership invariant, обновить устаревший source-contract test и исправить собственный test; затем новый CI.
- Финальный CI для актуального code commit `19203241ccce6754aa13181a01d7f7adda32608d`: run `47672548974` завершился `failure` только на шаге `Start local Supabase`. Build success; unit tests **186 passed / 0 failed**; `deno check` success. Локальная БД не стартовала из-за runner environment: Docker не смог привязать host port `54322` (`address already in use`); все migration/DB/concurrency steps были skipped. Это инфраструктурный конфликт порта, не ошибка кода; нужен повторный запуск после освобождения порта/без конкурирующего CI. Предыдущий run `47672469116` был cancelled после того, как unit tests и Deno check завершились success, при запуске следующего commit.
- Code commit: `6fb69684a9ed84131a5c6e246417dbcf462689f1` (7 files, including this journal). Diff review: only shared validator, three upload handlers, two tests and journal changed; no SQL, UI, cleanup scheduler, production settings or unrelated behavior. GitHub Actions push run `47672134036` (`Refactor build check`, run #1983) started for code commit `6fb69684a9ed84131a5c6e246417dbcf462689f1`, then was cancelled during `Setup Deno` before dependencies/tests because a follow-up journal commit was pushed and the workflow's concurrency policy cancelled the older run. No tests ran in that attempt. Для единообразия с остальными Edge Function modules добавлен file-level Deno lint suppression только для `any` в Supabase client adapter boundary; следующий push commit запускает новый CI.
- **Не изменялись:** `main`, production DB, hosted Storage, Telegram webhook и deployment. Никакого merge или deploy не выполнялось.
- Ручной Telegram WebView E2E, тест реального hosted Storage bucket и live production операции не выполнялись.


## Как пользоваться документацией — без повторного чтения всего репозитория

| Что нужно понять | Единственный основной документ |
|---|---|
| Где остановилась работа ИИ, что уже сделано, что открыто, какие проверки реально прошли | **Этот файл — `docs/AI_WORK_LOG.md`** |
| Как устроен проект и где находятся frontend/API/SQL/Telegram-модули | `docs/TECHNICAL_MAP.md` |
| Что представляет собой продукт и его пользовательские сценарии | `docs/PROJECT_OVERVIEW.md` |
| Как безопасно менять бизнес-логику | `docs/AI_CHANGE_PROTOCOL.md` |
| Детали конкретного ранее проверенного домена | Открывать только соответствующий профильный документ по необходимости |

`docs/AUDIT_PROGRESS.md` оставлен как совместимый указатель на этот журнал. `docs/AUDIT.md` и профильные аудиты — исторические технические материалы, а не отдельные журналы текущего состояния. Если их старые формулировки расходятся с блоком «Текущая точка» выше, приоритет у текущей точки и последних записей этого файла.

## Обязательное правило обновления — журнал ведётся параллельно с работой

**Документация является частью выполнения каждой задачи, а не отчётом после неё.** Не работай несколько шагов подряд «в голове» с обещанием записать всё потом.

1. До начала участка обнови блок «Текущая точка» и добавь статус `В РАБОТЕ`: цель, область, ожидаемые файлы и критерии проверки.
2. По мере исследования сразу записывай просмотренные файлы/сценарии, подтверждённые находки, исключённые гипотезы и неизвестные вопросы.
3. При изменении кода обновляй этот журнал в том же логическом наборе изменений/PR. Не оставляй code-only commit, если журнал доступен.
4. После каждого теста/CI немедленно записывай точную команду/run, проверенный commit и реальный результат.
5. При блокере немедленно записывай точную ошибку, предпринятые действия и конкретный следующий шаг.
6. Не переходи к следующему участку и не объявляй задачу завершённой, пока журнал не отражает фактическое состояние.
7. Перед финальным ответом заново открой журнал из GitHub и проверь, что последняя запись сохранена в нужной ветке.

Если журнал недоступен для обновления, останови дальнейшие изменения кода и сообщи о блокере. Запись в чате не заменяет документацию в репозитории. Новые AUDIT-ID и все рабочие отметки веди только здесь; параллельные журналы не создавай. Не перепроверяй закрытые области без конкретного повода.

---

## Хронологический журнал и подробные результаты предыдущих этапов

Ниже сохранено содержимое прежнего `docs/AUDIT_PROGRESS.md`. Исторические записи не удаляются; текущим состоянием считается блок в начале этого файла.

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


## DOCS-001 — единая точка входа и единый журнал ИИ (6 декабря 2026)

### Что изменено

- Создан этот файл `docs/AI_WORK_LOG.md`: в него перенесено всё содержимое прежнего `docs/AUDIT_PROGRESS.md`, включая историю этапов, AUDIT-001…AUDIT-030, найденные дефекты, риски, CI и ограничения. Сверху добавлена короткая актуальная точка восстановления.
- `docs/AUDIT_PROGRESS.md` превращён в короткую ссылку-указатель. Новые записи туда больше не добавлять.
- Корневой `AGENTS.md` изменён: при новом чате агент читает AGENTS.md и этот единый журнал, а не поднимает подряд весь AUDIT.md и остальные документы.
- `docs/AI_CHANGE_PROTOCOL.md` и `.github/copilot-instructions.md` направляют к тому же журналу.
- `docs/README.md` разделяет три вещи: журнал работы ИИ, техническую карту проекта и продуктовую документацию.
- `docs/AUDIT.md` помечен как исторический справочник технических доказательств, а не второй текущий журнал.
- Отдельная карта проекта остаётся в `docs/TECHNICAL_MAP.md`; продуктовый обзор — в `docs/PROJECT_OVERVIEW.md`.

### Правило на будущее

Все новые пометки о работе ИИ, аудиты, открытые пункты, тесты, CI, коммиты и точка остановки записываются только в `docs/AI_WORK_LOG.md`. Не создавать новые журналы по направлениям. Исторические документы не удалялись, чтобы не потерять доказательства и контекст.

### Проверка

- Изменения документационные; исходный код, migrations, `main`, production, Telegram webhook и deployment не затрагивались.
- CI не запускался: логика и код приложения не менялись.
- GitHub API подтвердил создание/обновление всех перечисленных документов. После фиксации проверить финальный HEAD и повторно открыть главную точку входа.


## RESUME-001 — продолжение после объединения документации (6 декабря 2026)

### Выполнено в этом сеансе

- Перед началом работы прочитан единый журнал `docs/AI_WORK_LOG.md`; исторические файлы AUDIT-027 и AUDIT-030 повторно не перечитывались.
- Актуальный branch HEAD сверён через GitHub: `c5c6161f24f83619409c74a501996d75786dcc0e`.
- Проверена доступность рабочей среды: локального checkout `TendorX/BendorX` нет; `supabase` CLI и `docker` не установлены.
- Одна попытка получить checkout через `git clone --depth 1 --branch fix/refactor-stability` завершилась ошибкой DNS: `Could not resolve host: github.com`. Повторять ту же сетевую попытку бессмысленно.
- По правилу Supabase не создавал миграцию с вручную придуманным timestamp и не пытался подменить `supabase migration new` вызовом GitHub API.
- Код, migrations, production, `main`, Telegram webhook и deployment не изменялись.

### Статус и следующий шаг

AUDIT-027 остаётся единственной активной задачей для продолжения: добавить фильтр архивированных сообществ в `tx_report_queue_page` и pgTAP archive → hidden → restore → visible. Для безопасного выполнения требуется доступный checkout с Supabase CLI и Docker. Как только среда доступна, первым действием создать migration штатной командой, затем добавить тест, выполнить clean local reset и полный CI. До этого не начинать параллельный случайный аудит и не заявлять, что AUDIT-027 исправлен.

### Документация

Эта запись внесена сразу после проверки блокера в тот же единый журнал. Следующее изменение кода должно сопровождаться обновлением этого файла в том же рабочем этапе, до объявления результата.


## DOCS-002 — усиление промпта: обязательная синхронная документация (6 декабря 2026)

### Что обнаружено в прежних инструкциях

- В корневом `AGENTS.md` было сказано обновлять журнал после завершённого этапа/рабочей сессии, но не было достаточно жёстко запрещено вести несколько шагов без записи.
- В Copilot-инструкции журнал перечислялся среди обязательных документов, однако не задавался явный пошаговый цикл «план → исследование → изменение → тест → запись» и не запрещалось откладывать документацию.
- Frontend-инструкция не содержала отдельного обязательного правила синхронного обновления единого журнала.
- `CONTRIBUTING.md` требовал обновлять профильные документы при некоторых типах изменений, но не делал рабочий журнал частью каждой задачи.

### Что изменено

- `AGENTS.md` — добавлено критическое правило: журналировать до начала участка, фиксировать каждое существенное действие сразу, включать журнал в тот же логический набор изменений, фиксировать тесты и блокеры, не переходить дальше без актуальной записи. Уточнено восстановление контекста: единый журнал вместо повторного чтения исторического `AUDIT.md`.
- `.github/copilot-instructions.md` — переписана точка входа и добавлено короткое обязательное правило, которое Copilot получает как репозиторную инструкцию.
- `.github/instructions/frontend.instructions.md` — синхронная документация теперь обязательна для каждой frontend-задачи.
- `docs/AI_CHANGE_PROTOCOL.md` — добавлен раздел 11 с тем же обязательным рабочим циклом для всех ИИ-агентов; чтение профильных документов ограничено реальной необходимостью.
- `CONTRIBUTING.md` — документация и журнал объявлены частью каждой задачи, а не послерабочим отчётом.

### Коммиты

- `98acc7c08b44fb5950810f0b1c880def5616e736` — AGENTS.md.
- `e72a26ad9066a684877146b0718a41acc05922be` — Copilot instructions.
- `f2f6d75cc56b9df8ce1cd7e990765e7d23b9fdc0` — frontend instructions.
- `efe47b217816d3f455c32108f92b0d746c6c58fc` — AI change protocol.
- `2f49a684b2e6b7de9941acab80baecb98433dec0` — CONTRIBUTING.md.

### Проверка и ограничения

- Каждый файл повторно получен из GitHub до изменения; изменения выполнены в `fix/refactor-stability`.
- Код приложения, SQL migrations, production, `main`, Telegram webhook и deployment не менялись.
- CI не запускался: изменялись только markdown-инструкции.
- После изменений повторно получены из GitHub все пять файлов: `AGENTS.md`, `.github/copilot-instructions.md`, `.github/instructions/frontend.instructions.md`, `docs/AI_CHANGE_PROTOCOL.md`, `CONTRIBUTING.md`. Во всех обнаружены правила синхронного ведения журнала; `docs/AI_WORK_LOG.md` повторно открыт, запись DOCS-002 присутствует. Branch HEAD на момент проверки: `fa02e3089953b0bf5fa36641d64c600ddcf6d5d0`.

### Текущая точка продолжения

После проверки промпта вернуться к AUDIT-027. Он остаётся заблокированным отсутствием локального checkout, Supabase CLI и Docker в рабочем окружении. Не создавать migration-файл вручную через GitHub API; нужен штатный `supabase migration new`, clean local reset и pgTAP.


## ENV-001 — повторная проверка локальной среды для AUDIT-027 (6 декабря 2026)

- Проверена текущая контейнерная среда через shell: рабочий каталог `/`; доступен `git 2.47.3`.
- `supabase` CLI отсутствует; `docker` отсутствует.
- В `/mnt/data` не найден локальный checkout с каталогом `.git`.
- Новую попытку `git clone` не выполнял: в предыдущей сессии та же операция уже завершилась DNS-ошибкой, а условия сетевого доступа не изменились.
- Поэтому AUDIT-027 остаётся заблокированным. Не создавать миграцию вручную и не менять SQL через GitHub API.
- Никакие файлы приложения/миграций, production, `main`, Telegram webhook или deployment не менялись.
- Следующий шаг остаётся прежним: получить рабочий локальный checkout с Supabase CLI и Docker; затем создать migration командой `supabase migration new`, добавить pgTAP regression и выполнить clean local reset/CI.


## RESUME-002 — поиск безопасного CI-пути для AUDIT-027 (6 декабря 2026)

- Сверен актуальный HEAD `fix/refactor-stability`: `b30ea6078ad7aee7c3ca89f0e5735be798550599`.
- Прочитаны `AGENTS.md` и текущая точка единого журнала; возобновление без повторного чтения исторических аудитов.
- Цель текущего участка: выяснить, можно ли использовать уже существующий GitHub Actions runner как локальную по смыслу среду с Supabase CLI и Docker, не затрагивая production.
- До подтверждения workflow, его триггеров, секретов и target project никакие workflows не запускаются и миграции не меняются.


### RESUME-002 — результат проверки CI и выбранный способ снять блокер

- Проверен `.github/workflows/refactor-check.yml`: триггер только push в рабочие ветки и PR в `main`; runner `ubuntu-latest`; права `contents: read`; шаги включают Supabase CLI 3.5.0, `supabase start`, `supabase db reset --local`, `supabase test db`. Workflow не содержит deploy, production secrets или команд обращения к удалённому Supabase.
- Run `47665128529` (commit `286c20979a43e8645d694be6ba19f7917dbad3d3`) завершён со статусом `success`.
- Фактические успешные шаги: frontend build; `npm test`; Deno type-check Edge Functions; setup Supabase CLI; local Supabase start; clean local migration reset; `supabase test db`; build output checks.
- Run `47665017191` для более раннего commit был `cancelled` из-за следующего push в той же concurrency group; это не ошибка тестов.
- Источник миграции подтверждён: `supabase/migrations/20261206130000_moderation_queue_keyset_pagination.sql`, функция `public.tx_report_queue_page`; в CTE `page` есть `join public.communities c`, но отсутствует `and c.deleted_at is null`.
- Уже подтверждённый минимальный scope остаётся прежним: добавить только фильтр архивированных сообществ в queue query, не удалять/не менять pending report; добавить pgTAP проверку archive → hidden → pending preserved → restore → visible.
- Следующий шаг: использовать CI runner только для CLI-generated timestamp/skeleton (временная instrumentation с artifact), затем вернуть workflow без временных изменений; финальный commit содержит только migration, regression test и этот журнал. После этого полный clean CI должен пройти.


## RESUME-003 — временный CLI migration generator в изолированном CI (6 декабря 2026)

- Подтверждён полный успешный baseline CI run `47665128529`; он показал, что GitHub runner располагает Docker и Supabase CLI 3.5.0 и выполняет clean local reset/pgTAP без подключения к production.
- Для соблюдения требования Supabase не задавать timestamp вручную подготовлен временный workflow `.github/workflows/audit-027-generate-migration.yml`. Он срабатывает только на push в `fix/refactor-stability` с маркером `[audit-027-generate]`, проверяет `supabase migration new --help`, выполняет `supabase migration new audit_027_hide_archived_reports_from_queue` и загружает полученный skeleton как краткоживущий artifact. Permissions ограничены `contents: read`; workflow не получает secrets и не подключается к удалённым Supabase-проектам.
- Этот workflow — временный инструмент только для получения CLI-generated filename; он будет удалён в итоговом commit вместе с внесением миграции и regression test. Основной `refactor-check.yml` не меняется.
- Ветка содержит более поздние по timestamp миграции `20261206160000`, `20261206170000`, `20261206171000`; проверено, что они меняют соответственно `tx_review_community_edit`, `tx_edit_queue_page` и `tx_review_community_edit`, а не `tx_report_queue_page`. Поэтому CLI timestamp, сгенерированный после `20261206130000`, может быть применён до этих независимых edit-queue migrations без изменения их порядка/поведения. После генерации проверить фактический timestamp и расположение в цепочке.
- Следующий шаг: дождаться только этого одноразового artifact, извлечь CLI-generated skeleton, добавить минимальный `c.deleted_at is null` в новую миграцию и pgTAP archive → hidden → pending preserved → restore → visible. Удалить временный workflow в том же итоговом изменении; затем проверить полный clean CI.


- Техническая отметка: временный workflow добавлен commit `9ed5b8f5c530cde811ad52eabf8112e524abfde8`. Его job намеренно запускается только при наличии маркера `[audit-027-generate]` в сообщении push-коммита; следующий небольшой commit журнала содержит этот маркер и запускает ровно одноразовую генерацию. Само добавление workflow без маркера не запускает job.


## AUDIT-027 — исправление очереди жалоб для архивированных сообществ (6 декабря 2026)

### CLI-generated migration

- Supabase CLI 3.5.0 установлен на одноразовом GitHub Actions runner.
- Команда `supabase migration new --help` выполнена успешно; затем выполнена `supabase migration new audit_027_hide_archived_reports_from_queue`.
- Artifact run `47665585961` содержал пустой skeleton `20261206151335_audit_027_hide_archived_reports_from_queue.sql`; путь и timestamp извлечены из фактически созданного CLI-файла.
- Временный workflow `.github/workflows/audit-027-generate-migration.yml` после получения artifact удалён из итогового изменения. Основной `.github/workflows/refactor-check.yml` не менялся.

### Изменение

- В CLI-generated migration полностью переопределена только `public.tx_report_queue_page(...)` на базе действующей функции из `20261206130000_moderation_queue_keyset_pagination.sql`.
- В CTE `page`, до сортировки/лимита, добавлен предикат `and c.deleted_at is null`. Архивированные сообщества больше не попадают в actionable queue и не занимают места/курсор страницы.
- Запись `community_reports` не удаляется и её статус не меняется: pending-жалоба сохраняется и вновь становится видимой после восстановления сообщества.
- Сохранены функция, параметры, `SECURITY DEFINER`, пустой `search_path`, сортировка/keyset cursor, JSON contract и execute grants только для `service_role`; добавлен schema reload.

### Regression test

- Новый `supabase/tests/report_queue_archived_community.test.sql`, 7 pgTAP assertions: видна до архивации; archive RPC succeeds; скрыта в очереди; остаётся pending; restore RPC succeeds; снова видна; остаётся pending.
- Тест использует только synthetic fixtures и завершает работу `rollback`.

### Ограничения до CI

- SQL и тест добавлены в рабочую ветку commit `df99a47f1d6dc6f6c755e4de17683509a18af865`; итоговый clean reset и pgTAP ещё не подтверждены. Временный generator workflow удалён в этом же commit.
- Production, `main`, webhook и deployment не затрагивались.


- После атомарного code+docs commit `df99a47f1d6dc6f6c755e4de17683509a18af865` повторно проверены через GitHub обе новые SQL-страницы и diff: миграция содержит ровно требуемый фильтр в CTE до `limit`; тест содержит `plan(7)` и все семь archive/restore assertions. Временный `.github/workflows/audit-027-generate-migration.yml` удалён; основной CI workflow восстановлен без изменений. Следующий commit этого журнала только фиксирует checkpoint и инициирует полный CI для того же code tree.


### AUDIT-027 — результат полной проверки

- Итоговый CI run `47665707369` завершился `success` на branch commit `814514ddb4a80a3e8d44ff63e7847c9fd4839f79` (кодовое изменение находится в `df99a47f1d6dc6f6c755e4de17683509a18af865`).
- Успешны все шаги: frontend build, `npm test`, Deno Edge Function checks, setup Supabase CLI, local Supabase start, `supabase db reset --local`, `supabase test db`, build output checks.
- Лог `supabase test db`: `Files=14, Tests=131`, `Result: PASS`; новый `supabase/tests/report_queue_archived_community.test.sql` отмечен `ok`.
- Новая миграция применена в чистой локальной базе; migration ordering подтверждён reset.
- Временный генератор удалён; `refactor-check.yml` не менялся.
- Ограничение: ручной Telegram admin UI/E2E не выполнялся. Production, `main`, webhook и deploy не затрагивались.
- AUDIT-027 помечен `ПРОВЕРЕНО` в пределах SQL/RPC regression. Следующий отдельный риск — AUDIT-029; требуется отдельное воспроизведение concurrency, прежде чем менять lock order.


## AUDIT-029 — подготовка двухсессионной проверки deadlock (6 декабря 2026)

- Статус: `В РАБОТЕ`.
- Область: только SQL-функции `public.tx_resolve_report` и `public.tx_admin_purge_with_reason`, FK cascade `community_reports.community_id -> communities.id`, и тестовая инфраструктура изолированного GitHub Actions runner.
- План: (1) повторно сверить точные тела текущих функций и lock order в migrations; (2) выяснить, доступны ли в локальном Supabase CI необходимые средства для двух независимых psql sessions; (3) подготовить детерминированный тестовый harness с synthetic rows; (4) воспроизвести либо опровергнуть deadlock; (5) только при воспроизведении предложить минимальную нормализацию lock order и regression test.
- Критерий: фактическое воспроизведение `40P01` при конкурирующих операциях либо доказанное отсутствие deadlock в детерминированном сценарии. До этого никаких изменений lock order.
- Начальный branch HEAD: `a63de67a7537d158a15f0b2c4f3bc3a5793ece91`.


### AUDIT-029 — фактический lock order и временный CI harness

- Повторно проверены актуальные migration definitions: `tx_resolve_report` сначала делает `SELECT community_reports ... FOR UPDATE`, затем `SELECT communities ... FOR UPDATE`; `tx_admin_purge_with_reason` сначала делает `SELECT communities ... FOR UPDATE`, затем `DELETE FROM communities`.
- `community_reports.community_id` имеет FK `REFERENCES public.communities(id) ON DELETE CASCADE`. Следовательно, purge после блокировки community удаляет связанные report rows, а resolve держит report row до получения блокировки community — потенциальный цикл подтверждён статически, но runtime deadlock ещё не воспроизведён.
- Для детерминированного воспроизведения готовится одноразовый GitHub Actions workflow: локальный Supabase после clean reset, две независимые `psql` sessions, временный `BEFORE DELETE` trigger только на synthetic community, который задерживает purge после получения community lock. Session resolve в это окно блокирует pending report row и ждёт community; затем purge пытается каскадно удалить report row. Обе сессии используют короткий `deadlock_timeout` и ограниченный `statement_timeout`.
- Harness использует только synthetic fixture IDs и local CI database; workflow будет удалён после теста. До воспроизведения никакие production-функции/lock order не меняются.
- Начальный HEAD этой проверки: `3295c46bf5afb579315f8603085ce61577e513a5`.


- Для воспроизведения создан временный `.github/workflows/audit-029-concurrency.yml` в commit `4646f8a74038a0a75bf05c7c117dca093e0217b6`. Он ограничен веткой `fix/refactor-stability`, правами `contents: read`, локальным Supabase и synthetic fixtures; workflow запускается только при маркере `[audit-029-concurrency]`. Он будет удалён после получения результата. Следующий journal checkpoint содержит маркер для одноразового запуска.


### AUDIT-029 — первая попытка concurrency harness: ошибка конфигурации клиента

- Временный workflow run `47666131168` поднял Supabase локально, успешно выполнил clean `supabase db reset --local`, установил `psql` и создал synthetic fixtures/trigger.
- Сам concurrency сценарий не стартовал: обе psql sessions получили `FATAL: permission denied to set parameter "deadlock_timeout"`, потому что этот параметр недоступен текущей роли через `PGOPTIONS`. Это ошибка harness, а не подтверждение/опровержение deadlock.
- Исправление harness: убрать `deadlock_timeout` из `PGOPTIONS`, оставить только разрешённый `statement_timeout=15000ms`. Использовать штатный server default deadlock detection timeout; искусственная пауза trigger остаётся 5 секунд, чего достаточно для запуска обеих сессий.
- Lock order и приложение не менялись. После повторного прогона удалить временный workflow и записать фактический результат.


- Повторный запуск одноразового harness инициируется этим commit после удаления неподдерживаемого `deadlock_timeout` из `PGOPTIONS`; используется только `statement_timeout=15000ms` и штатный deadlock detector PostgreSQL.


### AUDIT-029 — уточнение concurrency schedule после второй попытки

- Harness run `47666384318` успешно поднял и reset локальный Supabase, подключил `psql` и выполнил обе сессии, но ожидаемый цикл не возник: purge завершился успешно, а resolve после ожидания получил `TX006` (репорт уже удалён каскадом). Это показывает, что предыдущая trigger-based задержка не гарантировала, что resolve удерживает report row до попытки purge; результат не опровергает статический lock inversion.
- Новый детерминированный schedule убирает trigger: Session A сначала явно блокирует pending `community_reports` row (`FOR UPDATE`), затем спит 6 секунд и вызывает `tx_resolve_report`; через 1 секунду Session B явно блокирует `communities` row (`FOR UPDATE`), спит 1 секунду и вызывает `tx_admin_purge_with_reason`. Обе функции выполняются в тех же транзакциях, которые уже держат соответствующие строки. После паузы B пытается каскадно удалить report, а A — заблокировать community; цикл должен быть детерминированным.
- `deadlock_timeout` больше не задаётся; используется серверное значение по умолчанию. `statement_timeout=20000ms` ограничивает зависание. Приложение и lock order не менялись.


- Следующий push запускает повторный deterministic harness: сначала report row lock в resolve session, затем community row lock в purge session; временные `pg_sleep` создают контролируемое перекрытие удерживаемых locks.


### AUDIT-029 — deadlock воспроизведён, фактический lock graph требует уточнения

- Deterministic concurrency run `47666682974` завершился `success` как harness: он обнаружил PostgreSQL `SQLSTATE 40P01` при двух одновременных транзакциях на изолированной локальной Supabase базе.
- В error detail: `Process 346 waits for ShareLock on transaction 1658; blocked by process 355`; `Process 355 waits for ShareLock on transaction 1645; blocked by process 346`. Контекст — `while locking tuple ... in relation "profiles"`; SQL statement — `SELECT ... FROM public.profiles ... FOR UPDATE` внутри фактически исполнявшейся `public.tx_resolve_report`.
- Это уточняет первоначальную статическую гипотезу: просмотренная migration `20261130055625` содержит старое тело `tx_resolve_report` без `FOR UPDATE` профиля, но runtime доказывает, что актуальная функция была переопределена более поздней миграцией. Нельзя менять lock order, пока не найдено последнее определение и не разобран точный цикл (вероятная связь — профильная FK-блокировка при вставке `audit_log` плюс report row lock, но это пока гипотеза).
- Предыдущий harness attempt `47666384318` deadlock не воспроизвёл из-за недостаточно детерминированного порядка старта; его результат не считается опровержением. Второй harness предварительно блокирует report row и community row в разных транзакциях, затем вызывает обе функции; только этот run дал `40P01`.
- Ветка перед следующим исследованием: `f14834f6d04962fce424dc300a961e2af9d4c495`.
- Следующий шаг: найти все последующие определения `tx_resolve_report` и `tx_admin_purge_with_reason`, проверить FK/trigger блокировки `audit_log.actor_tid`, восстановить точный цикл по телам текущих функций. До этого не менять продуктовый SQL.


### AUDIT-029 — найдено актуальное переопределение и исправлена интерпретация предыдущего 40P01

- Найдена более поздняя миграция `20261202084222_lock_staff_authorization_admin_actions.sql` (SHA `6106c720f5fa0c717a2cdfcc16f32fca908cc0ea`), которая переопределяет обе функции. Актуальные lock order:
  - `tx_resolve_report`: actor profile `FOR UPDATE` → pending report `FOR UPDATE` → community `FOR UPDATE`.
  - `tx_admin_purge_with_reason`: actor profile `FOR UPDATE` → community `FOR UPDATE` → `DELETE communities` → FK cascade delete report.
- Это уточняет production-риск: при разных staff actors профильные locks не сериализуют две операции, и обратный порядок `report → community` vs `community → report` может дать deadlock. При одном и том же actor profile обе функции сначала блокируют одну profile row и тем самым сериализуются.
- Важная поправка к run `47666682974`: он получил `40P01`, но harness вручную блокировал report row и community row до вызова функций и использовал один actor. Error context был `profiles`; такой сценарий не соответствует штатному порядку production RPC и не считается доказательством именно report/community deadlock. Не использовать этот run как окончательное воспроизведение production-цикла.
- Первая trigger-based попытка `47666384318` использовала один и тот же actor; отсутствие deadlock объясняется сериализацией по profile row. Она также не опровергает риск для разных actors.
- Исправленный production-like harness: purge вызывается первым с actor B и временным `BEFORE DELETE` trigger на synthetic community, который держит community lock 5 секунд; через 0.5 секунды resolve вызывается с другим actor A. Resolve должен заблокировать report row, затем ждать community; после паузы purge каскадно ждёт report. Никаких ручных предварительных row locks.
- До нового теста и проверки его error detail никаких изменений lock order не делать.
- Branch HEAD на момент уточнения: `41b62cfabaec9ce7755939f696d9e8db016be2c8`.


- Исправлен harness для production-like воспроизведения: он использует разные actor profile IDs (resolve actor `900000000000029`, purge actor `900000000000031`) и не блокирует report/community rows вручную. Временный `BEFORE DELETE` trigger задерживает только purge после того, как реальная функция уже получила community lock. Теперь ожидаемый цикл соответствует текущим телам функций: resolve actor → report → ждёт community; purge другой actor → community → cascade ждёт report.


- Запускаю только одноразовый production-like concurrency harness: purge запускается с отдельным staff actor, затем resolve с другим staff actor, чтобы не было сериализации через одну profile row.


## AUDIT-029 — подтверждённый production-order deadlock и план исправления (6 декабря 2026)

### Подтверждение

- Run `47667017765` завершился `success` как reproduction harness на изолированной локальной Supabase DB. Использовались разные staff actors: resolve `900000000000029`, purge `900000000000031`, reporter `900000000000030`; никаких ручных row locks перед RPC не выполнялось.
- Purge запускался первым. Временный `BEFORE DELETE` trigger удерживал community row после того, как `tx_admin_purge_with_reason` получил её lock. Через 0.5 секунды запускался `tx_resolve_report` от другого actor.
- PostgreSQL выдал `SQLSTATE 40P01: deadlock detected`. Detail: process 357 ждал transaction 1691, заблокирован process 359; process 359 ждал transaction 1658, заблокирован process 357. Context: `while deleting tuple ... in relation "community_reports"`; SQL — FK cascade `DELETE FROM ONLY public.community_reports WHERE community_id = ...`, вызванный `delete from public.communities` внутри `tx_admin_purge_with_reason`.
- Актуальное определение обеих функций находится в `20261202084222_lock_staff_authorization_admin_actions.sql` (SHA `6106c720f5fa0c717a2cdfcc16f32fca908cc0ea`). Порядок: `tx_resolve_report` — actor profile → report row → community row; `tx_admin_purge_with_reason` — actor profile → community row → cascade report row. При разных actors профильные locks независимы, поэтому подтверждён цикл report/community.
- Тест с одним actor не воспроизводил deadlock, потому что обе функции сериализуются на одной profile row. Искусственный pre-lock тест `47666682974` не считается production-like: он создал дополнительный цикл через profile row. Оба результата сохранены как диагностический контекст, но подтверждением является именно `47667017765`.

### Минимальный предлагаемый фикс — ожидает согласования

1. В новой миграции переопределить только `public.tx_resolve_report`.
2. Сохранить первым lock actor profile (`FOR UPDATE`) для сериализации с изменением staff role/ban.
3. Сначала прочитать `community_id` pending report без блокировки report row.
4. Заблокировать community (`FOR UPDATE`, только если `deleted_at is null`), затем заблокировать pending report row (`FOR UPDATE`) и повторно проверить `id`, `status='pending'` и `community_id`.
5. Остальную бизнес-логику оставить без изменений: resolve/dismiss, freeze/delete actions, audit log, atomic in-app notification, JSON contract, errors и grants. `tx_admin_purge_with_reason` не менять.

Так обе операции используют общий порядок бизнес-строк `community → report`. Если purge уже держит community, resolve ждёт до cascade delete и после commit получает штатный `TX006`, не удерживая report row; если resolve первым захватил community, purge ждёт его завершения. Оба пути исключают цикл.

### Регрессионная проверка

- Перенести production-like двухсессионный сценарий в постоянный CI script: два разных staff actors, purge lock + задержка перед cascade, затем resolve.
- После фикса ожидаемое поведение: purge завершается, resolve после ожидания получает `TX006` из-за удалённого сообщества/репорта; `40P01` отсутствует.
- Подключить script к `refactor-check.yml` после clean local `supabase db reset`; оставить synthetic IDs и локальную БД. Повторить полный CI и сам concurrency test.

### Согласование

- 6 декабря 2026 владелец явно разрешил выполнить фикс и постоянный регрессионный тест («Да, я тебе всё разрешаю. Бери и делай»). Работа разблокирована; разрешение относится к этому AUDIT-029 fix, миграции и CI-тесту, но не к merge в `main` или production deployment.
- Временный workflow `.github/workflows/audit-029-concurrency.yml` удалён после получения результата. Основной `refactor-check.yml` не менялся.
- Production, `main`, Telegram webhook и deployment не затрагивались.
- Branch HEAD до этой записи: `f15980727a1b83e301b4e485b663ce28efddbc19`.


### AUDIT-029 — выполнение после явного разрешения владельца

- Статус: `В РАБОТЕ`; branch `fix/refactor-stability`; стартовый HEAD `bfb062914e7f92da735edaede374221859009520`.
- Разрешение владельца получено 6 декабря 2026: внести согласованный минимальный фикс и постоянный concurrency regression test без дополнительных вопросов.
- Подтверждённая текущая функция `tx_resolve_report` (migration `20261202084222_lock_staff_authorization_admin_actions.sql`) блокирует строки в порядке actor profile → report → community; purge — actor profile → community → FK cascade report. Runtime reproduction `47667017765` подтвердил `40P01` на разных staff actors.
- Реализация: сохранить actor authorization lock и все validations/contracts/actions/notifications/grants; для report сначала прочитать community_id без row lock, затем lock community, затем lock pending report и повторно проверить его status/community_id. `tx_admin_purge_with_reason` не менять.
- Тест: постоянный локальный CI concurrency script с разными staff actors, синтетическими fixtures и задержкой `BEFORE DELETE`, который проверяет отсутствие `40P01`, успешный purge и ожидаемый `TX006` у resolve после каскадного удаления. Запускать только после clean local `supabase db reset`.
- Ограничения: `main`, production DB, webhook и deployment остаются неприкосновенными; не создавать/применять hosted migrations.
- Текущий этап до правок: проверка всех writers/consumers `community_reports`, точных grants и тестовой инфраструктуры; затем CLI-generated migration, script, CI integration, full CI.


- Проверка зависимостей AUDIT-029 завершена: в backend `report_submit` только вставляет `community_reports`; `report_resolve` вызывает только `tx_resolve_report`; других application writers статический GitHub search не выявил. `tx_admin_purge_with_reason` удаляет community, FK cascade удаляет связанные reports. Таблица/очередь читается через moderation RPC; report status mutation сосредоточен в resolve RPC. Текущий API contract и аргументы RPC менять не требуется.
- Проверены существующие pgTAP tests `report_resolution_atomic_notification.test.sql` (6 assertions) и `report_queue_archived_community.test.sql` (7 assertions): новые фикстуры используют свободный диапазон synthetic TID `900000000000029..031`, не пересекающийся с ними. Существующий тест atomic notification остаётся критической проверкой сохранения транзакционного поведения.
- Текущий локальный runtime в этой сессии по-прежнему без Supabase CLI и Docker; поэтому timestamp новой миграции будет создан штатной командой `supabase migration new` в одноразовом GitHub Actions runner с CLI v3.5.0. Это не обход CLI и не ручное придумывание timestamp. CI workflow будет возвращён в исходное состояние после получения имени.
- Проверен Supabase changelog: CLI v3 по умолчанию работает с локальной БД; hosted changes требуют отдельного подтверждения/`--yes`; в рамках этой задачи используется только локальный CI stack. CLI v3.5.0 требует Postgres 15+ для локального стека; существующий основной CI уже запускает Supabase CLI 3.5.0.
- Следующий шаг: получить CLI-generated migration filename, затем создать миграцию, concurrency script и добавить его запуск в `refactor-check.yml` после clean reset. HEAD перед этим этапом: `db95886f478b39f11d76eb07d74182db4ea67169`.


- Для корректного имени migration добавлен временный workflow `.github/workflows/audit-029-migration-name.yml`, который запускает `supabase migration new audit_029_report_purge_lock_order` на GitHub runner с CLI v3.5.0. Workflow выполняется только при commit marker `[audit-029-migration-name]`, не подключает проект и не стартует БД; нужен исключительно для получения официального timestamp/filename. После генерации workflow будет удалён.

- Запускаю временный workflow генерации имени migration; ожидаю строку `CLI_GENERATED_MIGRATION=...` из реального Supabase CLI.

- Supabase CLI v3.5.0 успешно выполнил `supabase migration new audit_029_report_purge_lock_order` в isolated GitHub runner. Официально сгенерирован файл `supabase/migrations/20261206153846_audit_029_report_purge_lock_order.sql` (workflow run `47668174858`). Timestamp не придумывался. Временный generator workflow больше не нужен и будет удалён в одном коммите с рабочей миграцией.


### AUDIT-029 — реализация lock-order fix и постоянного regression harness

- CLI-generated migration: `supabase/migrations/20261206153846_audit_029_report_purge_lock_order.sql`.
- Изменена только `public.tx_resolve_report`: actor profile authorization lock и validations сохранены; первый report lookup теперь читает только `community_id` без блокировки строки; затем блокируется активное сообщество; после этого pending report блокируется и повторно проверяются report ID, community ID и status. При исчезновении/обработке записи сохраняется `TX006`.
- `tx_admin_purge_with_reason`, API action/аргументы RPC, JSON response, audit log, freeze/delete action, atomic in-app notification и grants не изменялись. `CREATE OR REPLACE FUNCTION` сохраняет существующие права выполнения.
- Добавлен постоянный двухсессионный тест `supabase/tests/report_purge_concurrency.sh`: synthetic staff actors разные; purge блокирует community и удерживает её через BEFORE DELETE pause; resolve стартует пока community lock удерживается; тест проверяет отсутствие `40P01`, успешный purge, `TX006` у resolve и отсутствие community/report rows.
- `.github/workflows/refactor-check.yml` запускает этот сценарий после clean local `supabase db reset`; добавлена установка `postgresql-client` для двух независимых psql sessions.
- Временный workflow генерации имени миграции удалён в этом же коммите.
- Статус: `ИСПРАВЛЕНО, НУЖНА ПРОВЕРКА`. Следующий шаг — review diff, затем полный CI на commit и разбор фактического результата (включая pgTAP и concurrency script).
- Ветка: `fix/refactor-stability`; родитель перед code change: `bc8db619bb1718d1f35524c4a9dba3527bcb309b`.


### AUDIT-029 — итог проверки CI (6 декабря 2026)

- CI run `47668281543` завершился `completed / success` на commit `f51d00b8597f361ea06a9d30a22a1910475547b0`.
- Вывод concurrency script: `AUDIT-029 regression passed: no 40P01; purge committed; concurrent resolve returned TX006.`
- Unit tests: `179 passed, 0 failed`.
- Database regression: `Files=14, Tests=131, Result: PASS`.
- Чистый migration reset, Deno checks, production build и build output verification прошли.
- После этого результата AUDIT-029 закрыт в пределах проверенного lock-order сценария. Ручной Telegram E2E и live production concurrency не выполнялись; production не затрагивался.


### Уточнение терминологии по AUDIT-029 (6 декабря 2026)

- Владелец уточнил бизнес-правило: поступление жалобы не должно автоматически блокировать, скрывать, замораживать или менять статус сообщества. Решение о любых санкциях принимает администрация при рассмотрении жалобы.
- Термин `community lock` в AUDIT-029 означает исключительно временную транзакционную блокировку строки PostgreSQL через `SELECT ... FOR UPDATE`, необходимую для согласованного порядка конкурентных SQL-операций. Это не блокировка сообщества как продукта и не модерационное действие.
- Исправление AUDIT-029 меняет только порядок DB row locks при одновременном resolve/purge; оно не вводит автоматическую модерацию и не меняет бизнес-статус сообщества. Не трактовать слова `lock`, `locked` в этом аудите как блокировку сообщества.
- Текущая AUDIT-016 rate-limit проверка продолжена без изменения SQL или модерационного поведения.


### Проверка бизнес-правила жалоб: никакого автоматического воздействия на сообщество (6 декабря 2026)

- По прямому запросу владельца подтверждено: подача жалобы не должна автоматически замораживать, архивировать, скрывать или менять статус сообщества. Любое действие над сообществом выбирает только уполномоченный администратор/модератор при ручном рассмотрении.
- Проверен `supabase/functions/api/handlers/community-reports.ts`: `report_submit` проверяет доступность сообщества, rate limit и сохраняет только новую строку `community_reports`; затем отправляет уведомление с явным текстом `Статус: ожидает рассмотрения. Сообщество не изменено.`. В этой ветке нет update/RPC для изменения сообщества.
- Действия `freeze` и `delete` допускаются только в `report_resolve`, передаются в `tx_resolve_report` после явного административного выбора; `dismissed` с любым действием кроме `none` отклоняется. Вариант `none` оставляет сообщество без изменений.
- AUDIT-029 использует слово `lock` только для кратковременного PostgreSQL row lock (`FOR UPDATE`) между конкурирующими транзакциями; это не community freeze/archive/moderation action.
- Чтобы зафиксировать это продуктовое требование от регрессии, добавляется статический тест на разделение `report_submit` и `report_resolve`. До теста приложение/SQL не меняются.

- Добавлен `tests/community-report-no-auto-action.test.js`: два статических регрессионных теста гарантируют, что `report_submit` только вставляет pending report и не вызывает resolve/update/freeze/archive/delete; community actions доступны только через явный `report_resolve`, а `dismissed` допускает только `none`. Ожидает CI на новом commit.


### Проверка CI статических тестов жалоб — 6 декабря 2026

- При возобновлении работы сверены `AGENTS.md`, `docs/AI_WORK_LOG.md` и актуальный GitHub branch HEAD.
- Branch HEAD подтверждён: `f26661a79fcee582c84d1fda3628be194ded079c`.
- Workflow run `47668890144` завершился `completed / success` на этом HEAD.
- Фактические логи job `146143136114`: unit tests — 179 passed; clean local Supabase migration reset — success; `AUDIT-029 regression passed: no 40P01; purge committed; concurrent resolve returned TX006.`; pgTAP — `Files=14, Tests=131, Result: PASS`; build output verification — success.
- Тест `tests/community-report-no-auto-action.test.js` находится в проверяемом commit и входит в успешный unit-test run.
- Статус проверки: CI подтверждает сборку, статические unit tests и локальные SQL/concurrency regressions. Ручной Telegram E2E и live production concurrency не выполнялись.
- Следующий функциональный участок для аудита: Storage и загрузка изображений — пройти upload flow от UI до Storage/metadata и cleanup, сначала только исследование, без изменений кода до подтверждения дефекта и необходимого согласования.


### Storage-аудит — первичная карта потоков (6 декабря 2026)

- Область открыта со статусом В РАБОТЕ; branch fix/refactor-stability. На момент начала исследования code HEAD: f26661a79fcee582c84d1fda3628be194ded079c.
- Прочитаны docs/AI_CHANGE_PROTOCOL.md, релевантный раздел docs/TECHNICAL_MAP.md, исторические записи docs/AUDIT.md по AUDIT-008/AUDIT-011, а также текущие файлы: src/features/communities/hooks/useAddCommunityFlow.js, src/features/communities/hooks/useCommunityEditFlow.js, src/features/communities/AddCommunityPage.jsx, supabase/functions/api/handlers/storage.ts, community-submission-create.ts, community-submission-edits.ts, community-admin-profile.ts, community-admin-status.ts, promotions-admin.ts, promotions-public.ts, supabase/functions/_shared/telegram-media.ts, supabase/functions/api/index.ts.
- Основной пользовательский upload flow: AddCommunityPage выбирает JPEG/PNG/WebP до 8 MiB; useAddCommunityFlow.uploadAvatar декодирует изображение в браузере, уменьшает максимальную сторону до 1200 px, canvas перекодирует в JPEG quality 0.86, затем вызывает upload_url и uploadToSignedUrl в bucket community-media. Путь подписанной загрузки формируется сервером как a/{tid}/{uuid}.jpg.
- Редактирование профиля использует отдельную, дублирующую обработку в useCommunityEditFlow.uploadEditAvatar: те же лимит размера, масштабирование, JPEG-конвертация, signed URL и upload. Оба клиентских пути не разделяют общий helper.
- storage.ts проверяет существование профиля и banned, применяет rate limit 10 upload URL / час на Telegram ID, затем выдаёт signed upload URL только для серверного пути a/{tid}/{uuid}.jpg. Прямая клиентская запись через service_role отсутствует.
- До создания заявки community-submission-create.ts проверяет формат owner path и наличие точного объекта; community-submission-edits.ts аналогично проверяет новый avatar path относительно tx_owner_community_edit_detail. SQL/RPC сохраняют путь в communities.avatar_path / revision payload; legacy approval без ключа avatar_path теперь сохраняет старый аватар, а явный null удаляет его.
- Другие Storage-потоки: telegram-media.ts кэширует Telegram profile photos в profiles/{tid}/telegram-avatar.jpg и chat photos в telegram-chats/{chatId}-{file_unique_id}.jpg; chat cache проверяет JPEG magic bytes и удаляет устаревшие файлы этого chat ID. Profile photo cache проверяет Telegram content-type и размер, но в просмотренном коде не проверяет magic bytes.
- Удаление: community-admin-status.ts после tx_admin_purge_with_reason удаляет avatar_path сообщества; promotions-admin.ts после tx_admin_remove_promotion удаляет channel_avatar_path; telegram-media.ts удаляет устаревшие chat photo objects. Archive path не удаляет аватар, что сохраняет возможность restore.
- Исторический AUDIT-011 уже отмечал отсутствие byte-level JPEG validation для пользовательской загрузки и отсутствие фоновой уборки объектов после брошенных форм, отклонённых редакций и замены старого аватара. Это известные потенциальные риски, а не автоматически подтверждённые дефекты; повторный аудит должен проверить, изменились ли они в текущем HEAD.
- На этом этапе код не изменялся. Не делались Storage mutations, production queries или удаления файлов. Неизвестными остаются полный список references на channel_avatar_path, поведение отказа/замены avatar в каждом lifecycle path, актуальные bucket policies и тесты для Telegram media cache.
- Следующий конкретный шаг: проверить lifecycle-сценарии submit → approve/reject, owner edit → approve/reject, admin edit, archive/restore/purge и promotion remove; проследить SQL reference поля и все storage delete callsites. Отдельно оценить безопасную стратегию orphan cleanup (reference scan + grace period) и возможность серверной проверки JPEG bytes. До доказательства дефекта и согласования существенных изменений код не менять.

### Storage-аудит — lifecycle и cleanup (6 декабря 2026)

- Дополнительно просмотрены community-admin-status.ts, moderation.ts, promotions-admin.ts, promotions-public.ts, migration 20261129153257_community_profile_edit_moderation.sql, migration 20261202084236_atomic_admin_community_edit.sql и migration 20261130055406_community_archive_restore_and_permanent_purge.sql.
- Soft archive сообщества не удаляет avatar_path; restore поэтому сохраняет фото. Permanent purge возвращает avatar_path из SQL RPC, после чего API handler вызывает Storage remove. Ошибка удаления только логируется; durable retry/outbox для этого действия в просмотренном потоке не найден.
- Owner edit approval обновляет communities.avatar_path из revision payload; reject меняет статус revision, но просмотренная SQL-логика не удаляет загруженный объект. Старый avatar после успешной замены также не удаляется. Admin edit обновляет avatar_path атомарно, но обработчик/SQL не сохраняют старый путь для последующей очистки.
- При новой заявке загрузка происходит до tx_submit_multi_complete. Если последующий API/RPC submit завершается ошибкой, путь уже загружен, но запись сообщества может не появиться; отдельный rollback/cleanup в uploadAvatar/submitCommunity не найден.
- Promotion remove вызывает Storage remove для channel_avatar_path после удаления записи promotion; ошибка только логируется. Требуется выяснить, может ли этот путь быть разделяемым/использоваться другим объектом, прежде чем считать безусловное удаление безопасным.
- Это подтверждает lifecycle gaps, ранее обозначенные в AUDIT-011, но не доказывает пользовательскую поломку. Нельзя удалять файлы без проверки всех активных references и срока хранения; архивные сообщества должны сохранять аватары для restore. Нельзя чистить только по age без исключения текущих community/revision/promotion references.
- Storage bucket настройки в tracked migration 20261123101039_006_storage_limit_and_event_trigger_acl.sql только обновляют file_size_limit и allowed_mime_types для community-media; сам bucket и policies этой миграцией не создаются. Исторический AUDIT.md сообщает о read-only production snapshot public=true, 8 MiB, JPEG и отсутствии storage.objects policies; актуальную hosted-конфигурацию в этой сессии заново не запрашивали и не меняли.
- Пользовательский upload backend проверяет путь и наличие точного объекта, но не скачивает bytes и не проверяет JPEG magic bytes. Клиентская canvas-конвертация даёт корректный JPEG для штатного UI, но не является серверной проверкой произвольного вызова signed URL. Это потенциальный hardening-риск, не воспроизведённый exploit.
- Текущий набор просмотренных тестов включает tests/community-edit-avatar-storage.test.js (проверяет ошибку list и точное имя файла) и SQL-тест legacy avatar semantics. Отдельного теста byte-level validation, failed-submit cleanup, rejected revision cleanup или Storage cleanup retry в найденных файлах не обнаружено.
- Следующий шаг: проверить все consumers/references channel_avatar_path и promotions lifecycle, затем подготовить безопасный вариант решения для orphan cleanup и byte validation. До предложения и согласования плана код не менять; текущая работа остаётся исследовательской.

### Storage-аудит — точечный дефект проверки admin avatar (6 декабря 2026)

- Подтверждён пробел в серверной валидации: community-submission-create.ts и community-submission-edits.ts проверяют точный объект в bucket community-media до RPC; community-admin-profile.ts для admin_edit_community передаёт avatar_path в tx_admin_edit_community без проверки существования Storage object.
- SQL tx_admin_edit_community проверяет, что новый путь имеет формат a/{p_actor}/{uuid}.jpg, но не проверяет наличие объекта. Поэтому авторизованный администратор может передать корректно выглядящий, но несуществующий путь; RPC сохранит его в communities.avatar_path, что создаст битую ссылку на изображение. Это подтверждённый контрактный пробел валидации, хотя штатный UI сначала загружает файл.
- Минимальный план: в community-admin-profile.ts до RPC проверять наличие точного файла только для avatar_path в папке текущего actor a/{tid}/; это сохраняет возможность оставить существующий аватар владельца (его путь имеет другой TID) и оставляет SQL-проверку ownership/формата неизменной. Пустой/null avatar_path по-прежнему означает явное удаление изображения.
- Добавить regression test в tests/community-edit-avatar-storage.test.js: проверка ошибки list, exact filename match и порядок проверки до tx_admin_edit_community. Никакие UX, SQL signatures, роли, moderation semantics и Storage policies не менять.
- Статус: ИСПРАВЛЯЕТСЯ. Файлы кода: supabase/functions/api/handlers/community-admin-profile.ts; tests/community-edit-avatar-storage.test.js. Проверки: unit tests и полный CI. Rollback — revert точечного handler/test commit; данные и файлы в Storage не изменяются.

### Storage — admin avatar validation patch (6 декабря 2026)

- Изменён supabase/functions/api/handlers/community-admin-profile.ts: перед tx_admin_edit_community проверяется точное наличие нового объекта, если путь относится к текущему admin TID a/{tid}/. Проверяется UUID filename, Storage list error и точное совпадение имени файла.
- Существующий аватар владельца (путь под другим TID) не проходит через новую проверку и остаётся допустимым без изменения. Пустой путь по-прежнему означает явное удаление. SQL RPC, сигнатура, авторизация, продуктовые правила и UI не менялись.
- Обновлён tests/community-edit-avatar-storage.test.js: добавлена регрессионная проверка проверки exact object до admin edit RPC; существующий тест owner edit сохранён.
- Коммиты правки handler: 7fb13dc5cc76be566ebd2382ffc4035228c451b1 и исправление regex 864ff95f6f91f50753b9c66c36ae1d6b2b3b7de1. Коммит теста: ef2ec3f41f9b7dca216881312087923cad2df074.
- Статус: ИСПРАВЛЕНО, НУЖНА ПРОВЕРКА. Следующий шаг — полный CI на актуальном HEAD; затем проверить фактические unit test output, Deno check и SQL suite. Код не считается проверенным до результата CI.

### Storage — итог CI для admin avatar validation (6 декабря 2026)

- GitHub Actions run 47670403259 завершился completed / success на HEAD 820a1a8b6c146180031ea2ab360c9cfa140d9440.
- Job 146147961983: production build success; unit tests 182 passed / 0 failed; Deno type-check success; local Supabase start success; все migrations применены к clean local database; AUDIT-029 concurrency regression success (no 40P01, purge committed, concurrent resolve returned TX006); pgTAP 14 files / 131 tests, Result: PASS; build output verification success.
- Логи unit tests отдельно подтверждают: community edit avatar lookup test — ok 64; admin community edit verifies a newly uploaded avatar before saving its path — ok 65. Общий итог TAP: # tests 182, # pass 182, # fail 0.
- Статус точечной правки admin avatar: ПРОВЕРЕНО в CI. Изменения только в handler и regression test; SQL, интерфейс, продуктовые правила и production Storage не менялись.
- Storage lifecycle аудит остаётся ЧАСТИЧНО ПРОВЕРЕНО: byte-level JPEG validation и безопасная уборка orphan-файлов остаются открытыми рисками. Не удалять файлы без reference scan/grace period и отдельного плана. Следующий шаг — завершить карту promotions/channel_avatar_path references и подготовить владельцу краткое предложение по безопасному hardening; не вносить существенные изменения до согласования.
- Ручной Telegram E2E, тест реального Storage bucket и live production операции не выполнялись.

### Storage — уточнение promotion references (6 декабря 2026)

- Проверены src/features/promotions/usePromotionManagement.js, usePromotionState.js, PromotionModals.jsx, components/PromotionCarousel.jsx, src/features/admin/AdminPromotionsSection.jsx, src/features/app/useAppFeatureActions.js, appScreenProps.js и App.jsx.
- Текущий видимый promotion carousel отображает community card и avatar_path сообщества через общий avatarUrl helper; AdminPromotionsSection также показывает row.community.avatar_path. channel_avatar_path не используется этими UI-компонентами.
- Текущий tx_admin_create_promotion в migration 20261202084249_audit_admin_promotion_removal.sql вставляет community_id/параметры размещения, но не заполняет channel_avatar_path. В просмотренном active promotion API поле channel_avatar_path всё ещё выбирается, а promotion_remove возвращает его и пытается удалить Storage object. Поэтому это поле выглядит legacy/совместимым; полный writer для старых записей в текущей ветке не подтверждён.
- В usePromotionManagement.fetchPromotionTelegramInfo остался отдельный upload signed URL → uploadToSignedUrl → setPromotionAvatarPath. Однако App.jsx не извлекает/не вызывает fetchPromotionTelegramInfo, текущие экранные props не передают promotionAvatarPath, а PromotionModals не содержит соответствующего UI. На текущем дереве это выглядит недостижимым legacy-кодом; не удалять его без отдельного подтверждения истории/назначения.
- Вывод: не делать вывод о безопасном удалении channel_avatar_path или legacy upload кода только по текущему UI. Перед cleanup потребуется инвентаризация старых promotion rows/active references read-only и политика сохранения истории. Production данные не запрашивались и не менялись.

### Storage hardening — исследование стратегии (6 декабря 2026)

- Прочитан docs/AI_CHANGE_PROTOCOL.md до любых изменений логики. Код не изменялся в этой фазе.
- Проверено, что community avatar upload создаёт серверный путь a/{tid}/{uuid}.jpg через handleStorageAction(upload_url); browser делает JPEG canvas conversion. Backend в submit, owner edit и admin edit сейчас использует Storage.list(search filename) + exact filename, не загружает содержимое объекта.
- В telegram-media.ts уже существует пример JPEG SOI-проверки (FF D8 FF) для Telegram chat photo cache; profile photo cache проверяет content-type/size, но не сигнатуру. Это не доказывает полную JPEG-декодируемость и не является общей валидацией пользовательского bucket.
- Tracked migration ограничивает bucket community-media 8 MiB и image/jpeg. Это согласуется с текущим клиентским canvas JPEG output. Hosted bucket settings не запрашивались в этой сессии.
- Предлагаемый byte-validation patch: общий helper в supabase/functions/_shared/ для точного download(path) из community-media, проверки object existence, размера до 8 MiB и JPEG SOI bytes FF D8 FF; подключить его к submit, owner edit и admin edit до соответствующих SQL RPC. Существующий avatar, переданный без изменения, не скачивать повторно; null/пустое значение оставить текущим удалением. Проверить error handling, memory cap и Deno unit tests. Это не меняет UI, права, SQL и модерацию.
- Предлагаемый cleanup не должен делать широкое Storage.list()+remove по возрасту: это не защищает от race между проверкой references и одновременным сохранением пути в community/revision. Также нельзя сканировать весь bucket, так как там лежат profiles/, telegram-chats/ и legacy promotion data.
- Безопасная архитектура cleanup: ограниченная таблица-кандидат для owner avatar uploads в a/{tid}/, запись candidate до выдачи signed URL; RPC, которые сохраняют новый avatar path, блокируют candidate row в той же транзакции и отказываются использовать candidate, уже захваченный cleanup; cleanup Edge Function атомарно claim-ит только старые candidates через FOR UPDATE SKIP LOCKED, проверяет live references (текущий communities.avatar_path, включая archived communities, и только pending community_edit_revisions.payload->>'avatar_path'), затем удаляет Storage object и помечает candidate завершённым. При Storage remove error — сохраняет retryable state/error metadata. Grace period — не менее 7 дней, настраиваемый; повторные попытки идемпотентны. Старые untracked objects не трогать автоматически.
- Для этой архитектуры нужно точно перечислить и обновить все SQL writers: tx_submit_multi_complete, owner edit RPC (tx_submit_community_edit_with_changes), tx_admin_edit_community и возможные admin/direct-create writers; это затрагивает migrations, SQL tests, Storage upload handler и scheduled Edge Function. До полной inventory всех writers и теста race нельзя включать deletion worker.
- Соседние сценарии, которые должны быть сохранены: pending community submission, immediately-approved admin submission, pending owner edit, accepted edit, rejected edit, admin profile edit, archive/restore (archived community avatar удерживается), permanent purge, unchanged legacy avatar, explicit avatar removal. Старые approved/rejected revision payloads не должны сами по себе удерживать файлы бесконечно, если UI/API их не использует; это требует проверки всех readers перед финализацией reference query.
- Риски/откат: validator может отвергнуть некорректные старые или нестандартные файлы; helper должен применяться только к новому a/{tid}/ upload, не к unchanged legacy path. Cleanup migration/worker можно откатить, сохранив candidates; не выполнять mass delete и не чистить legacy paths. Все тесты — local CI only; production Storage, cron и deployment не трогать.
- Текущий блокер перед кодом: нужно подтвердить владельцу именно описанный scope cleanup (только новые owner-avatar candidates, 7-day grace, live references + row-lock race protection; старые/untracked и другие bucket prefixes не удалять). После подтверждения — завершить inventory RPC writers/readers, затем implement + tests + CI.


### Поэтапный перенос реструктуризации в актуальный main — 6 декабря 2026

- Владелец подтвердил продолжение поэтапного переноса. Полный аудит остаётся отложенной отдельной задачей и в этот этап не включается.
- Создана изолированная ветка `integration/staged-main-2026-12-06` строго от актуального `main` HEAD `a6438bf3d46091d5ffebdbf5b79c8ca988db5434`. Открыт Draft PR #7: https://github.com/TendorX/BendorX/pull/7. `main`, production deployment, production DB и Telegram webhook не менялись.
- В интеграционную ветку добавлены базовые модули `src/config/appConfig.js` и `src/services/supabase/client.js`. В конфигурации сохранён актуальный состав ролей из main, включая `analyst`.
- С исходной ветки `fix/refactor-stability` HEAD `5002e641c40a224a75d9f4b9d4d3e1d3278c201f` перенесены 106 новых frontend-файлов: app coordinator, feature modules, components, hooks и раздельные CSS-файлы. На этом шаге не заменялись `src/main.jsx` и `src/styles.css`; исходный main stylesheet сохранён, чтобы не потерять поздние стилистические изменения main.
- До переключения runtime сверены известные расхождения с актуальным main и сохранены: роль analyst; порядок пунктов профиля; защитные значения CommunityCard callbacks/sets; сброс category_ids при переключении типа редактируемого сообщества на channel.
- Выявлена несовместимость новых support polling actions с API main: `support_unread` и `support_admin_unread` в текущем API main отсутствуют. Модуль `useSupportActions.js` адаптирован к существующим контрактам `support_list` и `support_admin_list`; автоматическое поведение и продуктовые правила не менялись.
- Добавлены 8 frontend regression test файлов и script `npm test`. CI workflow `.github/workflows/staged-integration-check.yml` выполняет install, production build, frontend tests и проверку build output; workflow не содержит deploy steps. Для совместимости с текущим main используется `npm install` без npm cache, поскольку в main нет lockfile.
- Runtime переключён через `src/App.jsx` на модульный coordinator `src/app/App.jsx` только в интеграционной ветке.
- GitHub Actions run `47678471135` завершился completed/success на commit `4ba1383518b1562b3124ea456011e0edfd0355f3`: production build PASS; frontend regression tests PASS — 21 passed / 0 failed; production output verification PASS.
- Проверка CSS selector inventory: из 554 уникальных class selectors модульных CSS-файлов 553 также присутствуют в актуальном `main/src/styles.css`; единственный отсутствующий selector `.queue-edit-website` не найден в проверенных активных main/modular JSX-компонентах. CSS runtime switch пока не выполнялся.
- Текущая точка: первый frontend runtime switch на модульную архитектуру прошёл CI. Это ещё не завершённый перенос. Следующие обязательные шаги: расширить API action compatibility inventory по всем feature hooks; проверить остальные расхождения main/refactor по поведению; добавить тесты на поддержку main API контрактов; проверить все пользовательские экраны и модальные сценарии; отдельно оценить modular CSS migration. Не выполнять merge PR, production deploy, production migrations или Telegram webhook changes без отдельного подтверждения.
- Сохранить продуктовые правила владельца: жалоба не блокирует и не скрывает сообщество автоматически; решение принимает администрация. Жалобы хранятся до явного удаления администрацией. Не добавлять автоматическое удаление жалоб или автоматическое ограничение сообщества.


### Frontend API compatibility and report safety checks — 6 декабря 2026

- Проверены 55 наиболее вероятных frontend hook/action/data modules на вызовы `api('action')`; action inventory сопоставлен с текущим `supabase/functions/api/index.ts` из `main`. После адаптации support polling неподдерживаемых frontend actions не осталось.
- Добавлен автоматический regression test `tests/frontend-api-compatibility.test.js`, который рекурсивно собирает API actions из `src/features` и сверяет их с API router текущего main. Промежуточный запуск выявил ошибку экранирования regex в самом тесте (не в runtime); matcher исправлен в commit `f6040222cc730793779b7eb385fb8104de1ca6df`.
- Добавлен regression test `tests/community-report-no-auto-action.test.js`: отправка жалобы только создаёт pending report; сообщество не меняется. Freeze/archive допустимы только в отдельном явном действии администрации при обработке жалобы. Текущая семантика хранения жалоб не менялась.
- Финальный GitHub Actions run `47678725058` завершился completed/success на HEAD `f6040222cc730793779b7eb385fb8104de1ca6df`: production build PASS; frontend regression tests PASS — 24 passed / 0 failed; build output verification PASS.
- Текущая интеграционная ветка содержит модульный frontend runtime и regression coverage для API compatibility, support polling, навигации, catalog counts, refresh lifecycle и ручной обработки жалоб. Это подтверждает успешный первый этап переноса, но не заменяет ручной Telegram WebView E2E и полный набор сценариев.
- Следующая точка: проверить пользовательские сценарии в браузерном/Telegram окружении и пройти оставшиеся отличия модульных экранов от актуального main; затем отдельно подготовить CSS runtime split. Не выполнять merge PR или production deploy без отдельного подтверждения. Полный аудит остаётся отложенным.


### Проверка feature parity и рулетки «Удиви меня» — 6 декабря 2026

- Добавлен `tests/frontend-feature-parity.test.js`: проверяет карусель с границами бесконечного цикла, раздельные списки каналов/чатов и ботов, состояние отправки жалобы, защиту от устаревших carousel transitions, bot discovery/leaderboard, category subscriptions и suggestions. Тест адаптирован к текущему monolithic API router и актуальным именам миграций main.
- Сверена логика `useSurpriseDiscovery.js` с актуальным main: тот же случайный winner, 42 позиции рулетки, остановка на winner index 35, reveal после 4.5 секунд, затем автоматическое открытие Telegram-ссылки через Telegram WebApp или заранее открытое окно; отдельная кнопка подтверждения не добавлялась.
- Добавлен `tests/surprise-auto-open.test.js`, защищающий автоматическое открытие выбранного сообщества. Первый запуск выявил только неточность тестового regex: вызов `tg.openTelegramLink(link)` защищён предыдущей проверкой `if (tg?.openTelegramLink)`; исправлено ожидание теста, runtime не менялся.
- GitHub Actions run `47679067989` завершился completed/success на HEAD `f6862cfe1378ccc43c7313bceceaf1932b39dd7e`: production build PASS; frontend regression tests PASS — 31 passed / 0 failed; build output verification PASS.
- Текущий frontend этап: модульный App runtime работает в изолированной интеграционной ветке; проверены API action compatibility, feature parity основных экранов, ручная обработка жалоб и автоматическое открытие Telegram в рулетке. Текущие main CSS и backend API/migrations оставлены без реструктуризации/изменений.
- Следующий этап — продолжить сверку экранов и интерактивных сценариев с актуальным main, затем отдельным небольшим этапом перевести stylesheet на модульные CSS imports только после проверки деклараций и поздних main overrides. Telegram WebView E2E и production verification всё ещё не выполнены; PR остаётся Draft, merge/deploy не выполнять. Полный аудит остаётся отложенным.


### Поэтапный перенос CSS — базовый слой и навигация — 7 декабря 2026

- Статус: В РАБОТЕ. Рабочая ветка переноса: `integration/staged-main-2026-12-06`; проверенный HEAD перед началом участка: `dfd277c1027072b4ee9dd57b2f8851cd37f1288a`. Draft PR #7 остаётся открытым; `main` не изменяется.
- Выбран ровно один переносимый слой: `src/styles/00-foundation-and-navigation.css`. Сверка с текущим `src/styles.css` показала, что все 256 верхнеуровневых CSS-блоков этого модуля дословно совпадают с первыми 256 блоками монолитного файла и идут в том же порядке. Остаток монолитного файла содержит ещё 179 блоков.
- План: вынести только этот непрерывный префикс из `src/styles.css`, подключить модуль перед оставшимся `src/styles.css` в `src/main.jsx`, не переключать весь `src/styles/index.css` и не трогать остальные CSS-модули, JSX, backend, API, migrations или UX.
- Критерии: сохранить исходный порядок CSS cascade; подтвердить, что извлечённый префикс совпадает с модулем; убедиться, что остаток начинается после последнего извлечённого блока; выполнить frontend tests и production build в CI. После этого пользователь вручную проверяет главную страницу и навигацию в Mini App. До подтверждения не переходить к следующему слою.
- Ограничения: никакого merge, deploy, production DB/Storage, Telegram webhook или изменений `main`.

- Выполнено: из `src/styles.css` вынесены первые 256 CSS-блоков, точное содержимое которых уже находилось в `src/styles/00-foundation-and-navigation.css`; оставшиеся 179 блоков сохранены в `src/styles.css`. Сравнение до записи проверило каждый из 256 блоков в том же порядке, включая полное содержимое деклараций и вложенные at-rule блоки. Commit: `f160241036fcaf464e386a76680108a7a7fc5007`. На этом промежуточном шаге runtime import ещё не переключён; следующий конкретный файл — `src/main.jsx`, затем regression test.
- Runtime CSS import подключён в `src/main.jsx`: `00-foundation-and-navigation.css` загружается непосредственно перед оставшимся `styles.css`, сохраняя исходный cascade order. Commit: `bccd87fe6ceda122dcc67aa5fdb28f5564c7703d`. Следующий шаг — добавить regression test, который защитит порядок импортов и отсутствие дублирования перенесённых базовых правил.
- Добавлен `tests/staged-css-foundation-split.test.js`: проверяет порядок runtime imports, наличие базовых selectors в выделенном модуле, отсутствие этих правил и font import в остатке монолитного файла. Commit: `e03ec526f5ad4ccd9f4be73f94f92b1c4f29c5a3`. Требуется CI на итоговом HEAD; ручная проверка в Mini App ещё не выполнена.
- CI run `47802351558` на HEAD `bee7346293dd5763d8c75e7e4eeb79cf1d978924`: production build PASS; frontend tests 31/32, FAIL только новый `staged-css-foundation-split.test.js`. Причина — проверка ошибочно требовала полного отсутствия `.bottom-nav` в остатке, но там закономерно сохранены отдельные адаптивные переопределения этого selector. Это ошибка тестового условия; CSS/runtime build прошёл. Исправить тест так, чтобы он запрещал дублирование базового правила, но разрешал media-query overrides; затем повторить CI.
- Исправлено только условие regression test: базовые `:root`, `.app-shell`, `.topbar` не должны дублироваться в остатке; базовые стили `.bottom-nav` должны быть в модуле, но последующие responsive overrides разрешены. CSS runtime не менялся. Commit: `7e8d3c39661b90f1c1ef67ec3bc0dbf1bb27522b`. Новый CI ожидается.


### CSS foundation split — итог CI и подготовка ручной проверки — 7 декабря 2026

- Повторно восстановлено состояние по фактическому HEAD и PR #7: рабочая ветка `integration/staged-main-2026-12-06`, HEAD `343047b9960be195f7df5fc92a1ab6b4c011313a`; PR #7 открыт, Draft, base `main` на `a6438bf3d46091d5ffebdbf5b79c8ca988db5434`. `main` не менялся.
- Итоговый CSS foundation split включает перенос 256 начальных CSS-блоков в `src/styles/00-foundation-and-navigation.css`, сохранение оставшихся 179 блоков в `src/styles.css`, подключение нового файла перед остатком в `src/main.jsx` и regression test `tests/staged-css-foundation-split.test.js`. Поздние responsive overrides `.bottom-nav` намеренно остаются в остатке.
- Исправлено только чрезмерно строгое условие regression test; production CSS/runtime после извлечения не менялся.
- Проверка CI: GitHub Actions run `47802548670`, event `pull_request`, commit `343047b9960be195f7df5fc92a1ab6b4c011313a`, completed/success. Шаги production build, `npm test` и output verification — success. Отдельный push-run `47802537897` отменён concurrency при запуске PR-run; это не является ошибкой кода.
- Статус CSS участка: `ИСПРАВЛЕНО, НУЖНА ПРОВЕРКА`. Ручная проверка в Telegram Mini App ещё не выполнена; следующий пользовательский сценарий — главная страница, верхняя панель, нижняя навигация, переходы между вкладками и прокрутка.
- Блокер для тестовой ссылки: существующий `.github/workflows/pages.yml` публикует только `main` в единственный GitHub Pages deployment; запуск его на integration branch перезаписал бы действующий сайт. Тестовая ветка содержит публичную конфигурацию backend, поэтому нельзя просто открыть preview с production backend для проверки изменяющих данные сценариев. Не менять production Pages workflow, не деплоить и не подключать тестовую ветку к production backend.
- Следующий конкретный шаг: подготовить изолированную preview-среду с отдельным URL и тестовым backend/config, не затрагивая действующий Pages deployment и production data. До подтверждения такой среды не просить пользователя проверять обычную production-ссылку и не переходить к следующему CSS-слою.


### Изоляция preview backend и hosting — 7 декабря 2026

- Проверены доступные Supabase проекты: `TendorX` (`jbqyndtrbqmvzghqihak`) — ACTIVE_HEALTHY, используется текущей публичной конфигурацией приложения; у него только production branch `main`, отдельной dev branch нет.
- Найден отдельный Supabase проект `BendorX-audit` (`kdxsysnmyukqqfksbovp`), но его статус INACTIVE. Не восстанавливать и не подключать его без подтверждения владельца; не предполагать, что он предназначен для preview.
- Текущий GitHub Pages workflow публикует только `main` в единственный production Pages site. Не запускать его на integration branch и не менять его для preview, чтобы не заменить действующий сайт.
- Для отдельного frontend preview предложено подключение Vercel; подключение пока не подтверждено. Никакой deploy не выполнялся.
- Статус: CSS foundation split ожидает ручной проверки. Preview environment заблокирована отсутствием подтверждённого отдельного hosting target и отдельного backend/config. Следующий шаг — после подтверждения владельца использовать отдельный preview host и решить, можно ли восстановить `BendorX-audit` как тестовый backend; production Supabase и Pages не использовать для тестовых изменений.
