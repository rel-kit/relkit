# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added is
> first seen to fail without the change. Keep implementation files at or under 250 lines.
>
> **Gate.** Phase 0 is a go or no-go gate: no product code starts until 0.6 records "go" for every item or a
> changed design the owner has seen.
>
> **Labs.** Every new export carries `@experimental`, and every new docs page carries the Labs badge.
>
> **Effect rules.** Every task that edits code follows the
> [use-effect skill](../../../.agents/skills/use-effect/SKILL.md) and reads its required references first.
> Before a task's box is ticked, every TypeScript file it changed passes `check_traits` against
> `.agents/traits` in its final state. Each phase that edits code ends with the `effect-reviewer` agent,
> which runs on Opus or Sonnet and is never the session that wrote the code.
>
> **Text.** Help text, CLI output lines, error catalog entries and docs pages are written with the
> `docs-writer` agent.
>
> **Machine.** One building or testing job at a time, at most four workers, every heavy command with a
> timeout. Each task runs only the narrow check it names; the full gate runs once, in phase 7. No task before
> phase 7 needs CI, a push or a Linux run.
>
> **No task waits.** A task uses only what an earlier task built, and no task needs a provider key. A rule, a
> code or a test that needs a later part is in the task that builds that part.
>
> **Generated files.** A task that adds an export, a code or a CLI flag writes its TSDoc and its catalog
> entry, and regenerates the reference, in the same phase. The docs task at the end of a phase writes the
> pages for what exists by then and names no package or command of a later phase.
>
> **End of a phase.** The phase's suites pass, `check_traits` passes on every TypeScript file it changed, the
> `effect-reviewer` agent has read the diff and its findings are fixed, and the phase is committed. The next
> phase starts after that commit.
>
> **Order.** Phases run 0 to 7. Work is on the branch `add-notifications`, cut from `main` after
> `add-exported-services` is merged, in the main checkout without a worktree. One pull request for the whole
> change, pushed for the first time in phase 7. Merging and npm are the owner's.
>
> **Findings.** A result that differs from what the design assumes is recorded under "Decided", told to the
> owner in the phase report, and does not stop the phase unless it is a gate item of phase 0.

## 0. Spike gate

- [x] 0.1 Attach members and a contract by hand to a small service inside `packages/relkit` (one function, one entity, one channel) and mount it in a scratch application through the internals of `importService`. List every place that finds an import by the text `importService`. Verify `relkit check` passes, the graph and registry show the members under the folder's name, two folder names give two sets of names, and whether `context.functions.<service>.<word>` of a mounted service has its real input type or `any` (design, Risks).
- [x] 0.2 In the same application run `relkit db migrate create` and `up` on Postgres, MySQL and SQLite. Verify the prefixed table exists, a second run writes no change, and a write from the application is refused.
- [x] 0.3 Subscribe a browser to the mounted channel through a pulled client contract, with a guard that reads the session. Verify a publish arrives, another user is refused, and leaving the channel out of the members removes the need for `cache`.
- [x] 0.4 Call the mounted function from a function and from a task. Verify that a failing caller rolls the row back in the first case, that the second commits on its own, and that the claim of design D8 gives each row to one of two processes on the three databases.
- [x] 0.5 Read the reference pages of FCM and OneSignal for the open facts: where the error code sits in FCM's body, whether `android_v2` covers the fields of design D14, and OneSignal's `ttl`, `idempotency_key` and answer without a recipient, and for the facts the design lists as open after the provider review. Verify each fact has a link, or a rule in the design under which the adapter is right whichever way the provider answers. No key is needed.
- [x] 0.6 Record the results in `design.md` under "Spike result": go or no-go per item and the decision each changes. Remove the scratch files. On a no-go without a changed design, stop and report to the owner.

## 1. The descriptor and the built-in service

- [x] 1.1 Add `defineNotification` and its types to `packages/relkit/src/notifications`, with the entry `relkit/notifications` (design D4). `provider` accepts any record, or a function of the input that returns one, until 2.2 types it by the entry. Verify with unit tests (frozen result, invalid options refused, a descriptor with `input` and `content` alone) and type tests for `content`, `channels`, `unless`, `preference`, `broadcast`, `provider` as a value and as a function of the input, and an unknown option.
- [x] 1.2 Give every place 0.1 listed one shared list of mounting calls, which holds `importService` and `defineNotificationsService`. Verify the existing import tests and a unit test of the list.
- [x] 1.3 Type the members of a mounted service from its export in the registry, for a package's `relkit build` output too, with a changeset of its own; a package built earlier keeps compiling. Verify a type test for both that a wrong input to an imported function fails, seen to pass before the fix. Then teach the compiler the kind: discovery, suffix, names, registry, dependency lists, manifest, nodes and edges (files: the `email` list in the design's context, less templates). Verify with compiler fixtures and type tests, including an application whose own service is named `notifications`.
- [x] 1.4 Write the built-in service as an exported service inside `packages/relkit`, with its five entities (design D3) and `listInbox`. Attach its members and contract in its source, and add `defineNotificationsService` (design D2), which needs no option, with `userId`, `locales` and the other options but `live`. Verify that a packed `relkit` mounts it without options on Bun and Node, a compiler fixture with the service in a folder of another name, and type tests of the options.
- [x] 1.5 Add the other inbox and preference functions of design D7: `getSummary`, `markSeen`, `markRead`, `archive`, `getPreferences` and `setPreference`. The device, group, identity and `removeUser` functions are in phase 2. Verify with tests on SQLite for paging by cursor while rows are added, counts at the cap, a foreign ID, retention filtering, and a choice kept per notification and channel.
- [x] 1.6 Add the check rules that need no push entry as modules under `compiler/check-probes`, each with its catalog entry: `…_SERVICE_MISSING`, `…_SERVICE_DUPLICATE`, `…_PREFERENCE`, `…_CHANNELS`, `…_DATABASE` and `…_AUTH`. Verify one failing and one passing fixture per code.
- [x] 1.7 Add the dependency kind and the client with `send` (design D6), whose `to` is a user ID or a list, to functions, event functions, tasks, middleware and raw routes. Verify integration tests for rollback with the caller, a commit from a task through the internal call of design D6, a repeated key, one key for two users, a list of 500 and of 501 recipients, a repeated ID in a list, and the three preferences of design D5, and a type test that one ID gives one receipt and a list gives a list.
- [x] 1.8 First fix the lost first event of an empty partition in every realtime provider, with its own changeset and a case in the shared conformance suite, seen to fail before the fix. Then add the channel, its publishes held until commit (design D9) and the option `inbox.live`. Verify under `relkit dev` and in a built server that an application's own channel still publishes at once, that `live: false` leaves the channel out and needs no `cache`, that a publish leaves after commit, that a rolled-back send publishes nothing, that a failing Redis does not fail a send, and the guard for another user.
- [x] 1.9 Add spans and redaction. Verify that no title, body, address, user ID or sensitive field is in a recorded trace.
- [x] 1.10 Refuse a notification in an exported service (design D17). Verify a compiler fixture.
- [x] 1.11 Write the pages "Notifications" and "Inbox and preferences", and review the text of this phase's codes. Verify the catalog test and `bun run test:docs`.
- [x] 1.12 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 2. Push: contract, devices and worker

- [ ] 2.1 Add `relkit/notifications/provider` with the contract and `definePushBehavior` (design D11): the three targets, the three optional methods and the data that declares them. Verify type tests and that importing it loads no module of the service.
- [ ] 2.2 Add the capability `push` and the category `push` in every place that repeats the list (design context), with typed `connection` and `provider` options (design D21) and the check `…_PROVIDER_OPTION`. Verify type tests for a type error with a sentence for each thing an entry lacks, a wrong category, an unknown connection, another provider's field in `provider` and a key RelKit owns, and the fixture of two entries without a choice.
- [ ] 2.3 Add `registerDevice` and `unregisterDevice` (design D10). Verify tests for a new address on one installation, a move to another user by installation and by address, removal without a session, the twenty-first device, and an adapter that is not configured.
- [ ] 2.4 Write the deliveries in `accept`: one per device with its locale, or one per user. Verify tests for two locales, no device, an adapter with user targets, and a size over the limit that writes nothing.
- [ ] 2.5 Build the worker as an Effect program (design D8) and start it from the generated server under the worker role. Verify with a fake adapter and a test clock: every row of the outcome table, `after`, `unless`, a preference turned off while waiting, expiry, an expired lease, and no start under `api`.
- [ ] 2.6 Verify two server processes on one Postgres database deliver 1,000 rows once each, and that a stop during a call waits for it.
- [ ] 2.7 Add hourly pruning. Verify each of the three limits with a test clock, and that it runs in an inbox-only application.
- [ ] 2.8 Measure 1,000 pushes against a stub that answers in 200 ms, on SQLite and Postgres, while requests run. Verify the numbers are recorded under "Decided"; 2.15 puts them in the operations page.
- [ ] 2.9 Add the local outbox and `--send-push` (design D12). Verify CLI tests for the line, the flag without an entry, missing variables with and without the flag, and the entry marked "no device".
- [ ] 2.10 Add broadcasts (design D22): `broadcast` in `accept`, with one item of an empty user and one delivery with an audience target, the adapter's limit for an audience, `to` typed by the entry, and the check `…_BROADCAST`. Verify one failing and one passing fixture of the check, integration tests for one row whatever the audience, a repeated key, rollback with the caller, a size over the adapter's limit, an answer that nobody matched and the outbox entry with its audience, and type tests for a user ID on a broadcast and an audience on another notification.
- [ ] 2.11 Add groups (design D23): `addToGroup` and `removeFromGroup`, the `join` and `leave` kinds in the worker, the calls a registering, changed or removed device queues (design D10), the membership read before each call, `to: { group }`, and the check `…_SERVER_ONLY` for a route that names a function for handlers. Verify a fixture of the check for each such function and, with a fake adapter: two devices give two calls, a new address joins again, a removed device leaves, an add and a remove before the worker ran leave no subscription, a rolled-back caller queues nothing, a name FCM cannot hold, 501 users, no call without an adapter that declares groups, none under `relkit dev` without the flag, and a call that failed for good logged with `RELKIT_NOTIFICATION_SYNC_FAILED` and no address.
- [ ] 2.12 Add `cancel` on the client and `removeUser` (design D26), which joins the functions `…_SERVER_ONLY` refuses, with the `cancel` and `forget` kinds in the worker. Verify tests for a cancel before the push left, after it left with and without an adapter that declares `cancel`, rollback with the caller, an unknown ID, and that `removeUser` leaves no row of the user, changes no other user's, queues `leave` and `forget`, and that an accepted one of those is deleted at once.
- [ ] 2.13 Add `locales` and render every locale for an adapter that declares `languages` (design D24). Verify tests for two locales, a send with a `locale`, a default locale that is not English, and the size limit per locale.
- [ ] 2.14 Add `getPushIdentity` and the rule for an entry whose adapter declares `identity` (design D25). Verify tests for a token that names the caller, an input with a user ID that is refused, no session, an entry with identity turned off with its log line and its answer without a token, and startup without the key under `relkit start` and under `relkit dev`; and that the key is in no response, log or span.
- [ ] 2.15 Write the pages "Push", "Broadcasts and groups" and "Delivery and operations", with an adapter written in the example, and review the text of this phase's codes. Verify the catalog test and `bun run test:docs`.
- [ ] 2.16 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 3. Adapters and the kit

- [ ] 3.1 Add `createPushConformanceHarness` to `@relkit/testing/push-conformance`, with the cases of each operation an adapter can declare. Verify it passes a correct in-memory adapter, passes one that has `send` alone, and fails one broken adapter per case.
- [ ] 3.2 Build `@relkit/fcm` (design D14): the send to a device, the field table, `provider` laid over the message (design D21) and `validateOnly`. Verify the conformance suite and tests for the token exchange, one refresh for ten calls at once, each error code, each row of the field table and a `provider` field that wins, on Bun, Node 22 and Node 24.
- [ ] 3.3 Add audiences and groups to `@relkit/fcm`: `topic` and `condition`, the topic subscription calls, and `groupPrefix`. Verify tests for 409, `UNREGISTERED` and a 404 without it, `allowMissing` on a `leave`, a refused permission that leaves the connection running and names the role, a group's topic under the prefix with a raw topic left as written, an empty prefix, and the declared limit for an audience.
- [ ] 3.4 Build `@relkit/onesignal`: the send to a user, the field table, `provider`, the language maps and the outcomes of design D14. Verify the conformance suite and tests for an answer with an empty `id` and with none, 429 with `Retry-After`, a body that is not JSON, a `template_id`, two locales and a default locale that is not English, on the same runtimes.
- [ ] 3.5 Add audiences, groups, `cancel`, `forget` and `identify` to `@relkit/onesignal`. Verify tests for each of the four ways of targeting and two of them at once, a tag set and removed under `groupPrefix`, two group names that differ only in a character a tag may not hold, a user OneSignal does not know who is created with the tag, a join that OneSignal refuses at its cap on tags, the delete-user and cancel-message calls, an ES256 token with the claims of design D25 that a WebCrypto check accepts, and a token on the user endpoints when the entry has an identity key, with the app key tried once after a refusal.
- [ ] 3.6 Write `templates/push-provider-starter`, the guide "Author a push adapter" with a section on declaring an optional operation, and the sheets for Novu and Web Push. Verify that the starter passes the suite as written and `bun run test:docs`.
- [ ] 3.7 Write the server half of the two integration pages: setup, the Firebase role that groups need, the order in which OneSignal's identity verification is turned on, OneSignal's cap on tags per user and the users a group creates there, the group prefix and what changing it leaves behind, the limits and what each drops. Verify `bun run test:docs`.
- [ ] 3.8 Register both packages in the release, boundary and description tables as `@relkit/resend` is. Verify the release-plan and boundary tests and a packed install of each.
- [ ] 3.9 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 4. Client

- [ ] 4.1 Put the input in the cache key of `useInfiniteRoute`, with its own changeset. Verify a test with two filters of one route that fails before the fix.
- [ ] 4.2 Add `enabled` to `useChannel`. Verify that no subscription opens while it is false, that one opens when it turns true, and that it closes when it turns false.
- [ ] 4.3 Add `useNotifications` and `useNotificationPreferences` (design D13). Verify tests for a live item, a reconnect, a gap, polling without a channel, an optimistic read that fails, and a type error for a missing route.
- [ ] 4.4 Add `usePush` with the adapter interface of the client half and `onMessage`. Verify tests for permission only in `enable()`, registration after it, a new address, a change of user, removal after sign-out, a push that arrives while the page is open, and a type error for a route the adapter's half needs.
- [ ] 4.5 Add `fcmWeb()` and `oneSignalWeb()` in the `./client` entries. `oneSignalWeb()` signs in with a token before the prompt, answers `userJwtInvalidated` with a new one and passes `locale` on (design D24, D25). Verify with stubs of both SDKs, a packed install of each `./client` entry, and that the browser bundle test finds no Effect module.
- [ ] 4.6 Write the page "Notifications in the browser" with a compiled example, and the browser half of the two integration pages, with the service worker file for FCM. Verify `bun run test:docs`.
- [ ] 4.7 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 5. CLI, testing and Inspector

- [ ] 5.1 Add `relkit add notification` with `--provider` and `--service-folder`, writing the descriptor and, the first time, the service and its routes: the identity route with `--provider onesignal`, and none for the three functions that are for handlers. Verify generator tests: the project passes `relkit check` as written with each provider, a second run adds only a descriptor, and a taken folder stops with nothing written.
- [ ] 5.2 Add the kind to `relkit rename`, go to definition and the migration rules' kind lists. Verify a rename test that changes every reference.
- [ ] 5.3 Add `app.notifications` and `createTestPushFake` to `@relkit/testing` (design D12). Verify a test of a fixture application that waits, delivers and reads the inbox, a broadcast in `sent()` with its audience, and the fake's record of a `join`.
- [ ] 5.4 Add the two bridge actions, the reads and both path allow-lists (design D16). Verify bridge tests for an unconfirmed send, an invalid input, a refused test send of a broadcast and an address that never leaves the server.
- [ ] 5.5 Build the Notifications page with the `design-engineer` agent. Verify browser tests for preview, test send, a broadcast without one, the kind of a delivery, the outbox and an empty state, and that a field named `body` is shown in the form. Update the macOS screenshots; the Linux ones are 7.6.
- [ ] 5.6 Write the CLI and Inspector text of the notification pages, regenerate the CLI reference, update the `relkit` skill and its template copies. Verify `bun run test:docs` and the skill copies test.
- [ ] 5.7 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 6. Proof

- [ ] 6.1 Add `orders.orderShipped` to `examples/commerce` with the service, its routes, one migration and a test that waits, delivers and reads the inbox through `app.notifications`. Verify its suite, that the old data and migrations are unchanged, and the flow in a browser under `relkit dev`: send, live item, read, outbox.
- [ ] 6.2 Prove the logistics application's flows in a scratch 1.x application with the same shape: a service of its own named `notifications`, an event function that tells two users, a redelivered event, the unread list. Verify each in the browser. The logistics application itself is not edited.
- [ ] 6.3 Run the whole push path against local HTTP stubs of both providers in the application of 6.2: the server under `relkit start` with test values for the keys, a real browser, and the stub in place of the provider's host. Verify the requests on the wire for a push, a group join, a broadcast and, with OneSignal, a signed identity that the stub checks; and that a dead address removes the device. When the owner's test keys are in the environment, send the same to the real projects and record it. Without them, the integration pages say that the adapter was proved against the documented API and not a live project, and "After this change" keeps the live proof; the task is complete either way.
- [ ] 6.4 Stop the server between claim and answer, and run with a wrong key for a minute. Verify the row is sent after the lease, and that no device is removed and the rows go out after the key is corrected.
- [ ] 6.5 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 7. Gate

- [ ] 7.1 Verify every new export carries `@experimental`, `bun scripts/maturity.ts`, `bun run konsistent -- validate`, the catalog and error pages, and `bun run test:docs`.
- [ ] 7.2 Measure `start-unchanged` and `build-unchanged` with `scripts/benchmark-dev-loop.ts`. Verify both stay within one second and an application without notifications is no slower.
- [ ] 7.3 Add changesets for every changed package. Verify the changelog check of `bun run check`.
- [ ] 7.4 Create a project from the packed packages, add a notification with `--provider fcm`, and run it on Bun and Node. Verify check, build, start and one stored push.
- [ ] 7.5 Validate with `openspec validate add-notifications --strict` and read every scenario of the deltas against the test that proves it.
- [ ] 7.6 Refresh the Linux screenshots in the Playwright Linux image, commit, and run `bun scripts/ci-local.ts --full` on that commit. Verify it passes.
- [ ] 7.7 Push, open the pull request and bring its CI to green. Failures are collected from the whole run and fixed locally before a second push.
- [ ] 7.8 Sync the specs, validate them with `openspec validate --specs --strict`, and archive the change as the last commit of the pull request. Verify CI is green on it. Merging and publishing are the owner's.

## After this change

- **Live provider proof (owner's keys).** One real push, one group, one broadcast and one verified sign-in
  through the owner's Firebase and OneSignal test projects, when 6.3 ran without them.

## Decided

- **Shape (owner, 2026-12-20).** Everything is inside `relkit`; no `@relkit/notifications` package.
- **Adapters (owner, 2026-12-20).** Firebase and OneSignal are built. Novu and Web Push get sheets.
- **Development (owner, 2026-12-20).** A local push outbox, with `relkit dev --send-push`.
- **Outside application (owner, 2026-12-20).** The logistics platform.
- **API review (owner, 2026-12-22).** Categories are dropped: a user chooses per notification, with `preference: "required"` and `"optIn"`. `defineNotificationsService` needs no option. `send` takes a user ID or a list as `to`, and `sendMany` is dropped. The channel `inApp` is named `inbox`.
- **Provider review (owner asked and kept all seven, 2026-12-22).** The change was read against the whole of the FCM and OneSignal APIs. Design D21 to D27 hold what was added, and the owner kept each: `provider` as the provider's own request, broadcasts to the provider's audience, groups, every language for a provider that holds the devices, a signed identity for OneSignal's sign-in, `cancel` with `removeUser`, and `onMessage` on `usePush`. Their tasks are 2.10 to 2.14, 3.3 and 3.5, with parts of 2.2, 3.2, 3.4, 4.4 and 4.5. The signed identity closes a hole of the first draft and is not optional where a OneSignal entry sends. Left out and named in D20: an inbox row for each member of a group, and one provider call for many users of one send.
- **Second reading of groups (owner, 2026-12-22).** Three gaps were found after the provider review, and the owner asked for all three fixes (design D23). A group's name at the provider is the entry's `groupPrefix` and the name, `relkit_` by default. `onesignal()` creates a user it is asked to tag and OneSignal does not know yet. A call that failed for good is logged with `RELKIT_NOTIFICATION_SYNC_FAILED`, which is how production sees a join that OneSignal refused at its cap on tags. They are in tasks 2.11, 3.3, 3.5 and 3.7; no task was added.
- **Kept in the review (owner, 2026-12-22).** `providers: { push: { default: fcm() } }`, the service file, the call `context.notifications.<service>.<word>.send`, and a notification's file in the service that owns it. Design, "What the owner's review changed", gives the reason for each.
- **Spike (2026-12-24).** Every item is a go. The changes it caused are in the design under "Spike result". Two keep Core as it is: only the service's own channel holds its events, and tasks still take no `functions`. One is a fix of an existing Core bug, the lost first event, in 1.8.
- **Seen in the spike and left alone.** A subscriber the guard refused asks again about four times a second. No hook of this change subscribes to another user's partition.
- **Order (owner, 2026-12-24).** The tasks were reordered before the start so that none needs a later one: the compiler kind and the list of mounting calls come before the built-in service, each check rule is in the task that builds what it reads, browser text moved from 3.7 to 4.6, and the commerce test from 5.3 to 6.1. Provider keys never block the archive (0.5, 6.3). CI runs in phase 7 alone, and the sync and the archive follow a green pull request. Each phase ends with its review and one commit.
- **Traits in 1.1 to 1.10 (2026-12-24).** The traits that disagree with `AGENTS.md` or with the code around a change were not applied: rare comments (required TSDoc), namespace imports, folder barrels, pipeable data types, `Array` helpers of Effect in public plain TypeScript, options objects for helpers, and one list per collection where the repository keeps typed tables. Findings in older code of a changed file were left.
- **Failing before this change (2026-12-24).** At `33770253f`, without any code of this change: `tests/compiler/commerce-example.test.ts`, and in `packages/cli/tests` two cases of `read-services/domain.test.ts`, one of `services/cleanup.test.ts` and `scaffolding/native-transaction.effect.test.ts` under Vitest. They are not this change's to fix; phase 7 checks whether CI runs them.
- **Built-in service (1.4).** Its graph nodes and entities carry `builtIn: true`, its messages name no package, and it is absent from the registry's imported services. `userId` is kept beside the import's state; the other options are validated props. An empty user ID is refused, since a broadcast is stored under it.
- **The `database` option of every import (1.4).** `context.database` of an import's member was always the default database, so an import bound to another one had none. The engine now gives a member the database its import is bound to. This also fixes `importService`.
- **Type cycle (1.4).** The registry names the built-in export directly. While `defineNotificationsService` has no type parameter, the fallback `typeof service["~imported"]` does not cycle either: the test in `notifications-discovery.test.ts` fails without the direct type only once the function is made generic.
- **Inbox functions (1.5).** Counts leave archived rows out and stop at 100. Reading or archiving a row also marks it as seen. A call takes 1 to 500 IDs. `setPreference` fails with `preferenceUnknown` (404), also for a broadcast or a channel the notification does not use, and with `preferenceRequired` (409).
- **`RELKIT_NOTIFICATION_DATABASE` (1.6)** comes from the rule that binds an import to a database, not from a module under `check-probes`, so that check, startup and migrations keep one rule.
- **Suites in one process (2026-12-24).** On this Mac `bun test` starts in this checkout with about 9,170 open file descriptors, and near 10,240 it can start no evaluator: `RELKIT_EVALUATOR_PROTOCOL_INVALID` for every later case. `tests/compiler` and `tests/integration/imported-service*` were run one file per process.
- **`relkit add auth` with an install (seen in 1.4, left alone).** In a packed application it fails with `RELKIT_ADD_VALIDATION_FAILED`, because the check runs before the auth entities are generated. With `--no-install`, an install and `relkit auth generate` it works, which `scripts/pack-and-smoke-notifications.ts` does.
- **Sending (1.7).** A repeated key writes the row's `repeatedAt`, so the database decides which of two sends at once was first, and keyed rows are written in the order of the users to avoid a deadlock. The function that stores a send, `accept`, is absent from the service's list, takes no session, and a route or a tool that names it gets `RELKIT_DEPENDENCY_PRIVATE`. An empty user ID, more than 500 users and a user for a broadcast fail with `RELKIT_NOTIFICATION_RECIPIENTS`; `content` that throws or returns wrong text fails with `RELKIT_NOTIFICATION_CONTENT`, which keeps the name of the error alone. The client of a broadcast has no method until 2.10. A receipt's `push` is `off` or `noDevice` until phase 2.
- **`upsert` on MySQL (1.7).** In a transaction it returned `null` for a row another transaction had stored, which failed sends with one key at once. The fix is in Core, with a changeset of its own.
- **Lost first event (1.8).** A partition remembers where its own removed history ends, so a checkpoint of the shared sequence is a gap only when an event of that partition was removed. A Redis partition written by an earlier release keeps the old answer until it is written again.
- **Partitions that count (1.8, review).** A partition counts towards the limit of 10,000 only while it holds an unexpired event or a live lease, for each user of the live inbox has one. An append removes a few expired ones, and one shared sequence says how far removed history went, so an old checkpoint is still a gap. The answer can be a gap that lost nothing: for a connected reader when the retention is under about 15 seconds, and for a client that was away longer than the shortest retention of the profile. A server of an earlier release beside a new one removes events and records only its newest sequence, so the end of the removed history counts only while it was written with that sequence. Partitions are dropped by the earlier of the caller's clock and the Redis server's. The limit is not exact while partitions of an earlier Redis release are still being moved over.
- **Live inbox (1.8).** The events of one send are one held send, with one record. Once the transaction commits they leave 32 users at a time, each user's in order, for 3 seconds at most for each `send`; what is left is interrupted and logged as one `RELKIT_DB_HELD_SEND_FAILED` that names no user. An event sent without a transaction to wait for has the same limit. With `live: false` the functions are defined again without the channel. The application's store check, not the service's contract, asks for `cache`.
- **Telemetry (1.9).** The functions of the service record neither input nor output, whatever the application's redaction mode, and the span `relkit.notification.send` names the notification and not its users. No part of a send's input is recorded anywhere today, with or without `sensitiveFields`, which `notifications-privacy.test.ts` proves for a stored, repeated, rolled-back and refused send. Task 5.4 applies `sensitiveFields` to the input that the Inspector's test send records.
- **Database of an import's members (1.10).** The binding is kept for each member's instance, by the `dependencies` object that every copy of its descriptor shares, not by its name, so two applications in one process keep their own. Thus a middleware and a channel guard of the package get its database too and an application's hook gets the default one. A bound database that is not open is an error, not the default one.
- **Failing before this change, also (2026-12-24).** `tests/integration/database-nested-held.test.ts` expects no diagnostics, and its fixture gets deprecation warnings. Its other assertions pass.
- **A service on another database (1.7).** A send joins the caller's transaction only when both use one database. To a service bound to another database it commits on its own, and a rollback of the caller does not undo it. The page says so. A send from middleware or a raw route also commits on its own: a request that fails later leaves the notification.
- **Exact comparison on MySQL (1.4, review).** The columns of the service that hold an identifier carry `utf8mb4_0900_bin`; `utf8mb4_bin` ignores a trailing space. The setting is `exact` on the field, which only RelKit's own entities can give. It is in the export's contract, the migration and the check, and the unique keys take 3,060 of MySQL's 3,072 bytes.
- **Length and cursor (1.5 and 1.7, review).** A user ID or key over 255 characters fails with `RELKIT_NOTIFICATION_TOO_LONG` in the client. A session's user ID over it is refused as a mistake of the `userId` option. A cursor whose time is after the year 9998 is an invalid cursor.
- **`markRead` (1.5, review).** Its input is one object, `{ ids?, all? }`, and exactly one is given; the type alone no longer refuses `{}`, the schema does.
