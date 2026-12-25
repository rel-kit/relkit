# Add notifications

## Why

A RelKit application has no way to tell a user that something happened. It builds the same parts by hand:
a table, a "mark as read" function, an unread count, a live channel and, for push, a device table and a
delivery loop with retries. None of it reaches the graph, `relkit check`, the tests or the Inspector.

**The application that needs it** is the owner's logistics platform, outside this repository. Its
`notifications` service has one table, one per-user channel, eight functions and three event consumers.
Reading it shows what hand-building costs:

- The unread count loads up to 1,000 rows and counts them in memory, and stops being right after that.
- "Mark all as read" updates row by row.
- A redelivered event stores the same notification twice; there is no idempotency key.
- Nothing reaches a user whose browser is closed.

It needs: an inbox with live updates, one message sent to several people at once, sending from event
functions that have no session, and push to the web. It is on RelKit 0.8 and has to move to 1.x before it
can use this change; that move is the owner's and is not part of this change.

The owner's plan ("Build Relkit notifications inbox-first, provider-agnostic", revision 2, 12 December 2026) was written against commit `ac9ffd1`. Emails and PDFs, name-based authoring, fast start and exported
services landed after it. This change is the plan corrected against the current source, then made smaller in
the owner's review of 22 December 2026, then read against the whole of the FCM and OneSignal APIs on the
same day; `design.md` lists every correction and addition with its reason.

## What Changes

- **A new descriptor, `defineNotification`, from `relkit/notifications`.** One named export per
  `*.notification.ts` file, in the service that owns it. Only `input` and `content` are required, and that
  much reaches the inbox; `channels`, `preference`, `urgency`, `examples` and `sensitiveFields` are
  additions. Its name is `<service>.<word>`, like every descriptor.
- **Handlers send through the context.** `dependencies: { notifications: ["orders.orderShipped"] }` gives
  `context.notifications.orders.orderShipped.send({ to: userId, input })`, the shape of an email's `send`.
  `to` is a user ID or a list of them. The recipient is always explicit, so the same call works in an
  event function or a task.
- **A user chooses per notification.** Each channel of each notification can be turned off. A notification
  marked `preference: "required"` cannot, and one marked `"optIn"` is not pushed until the user asks. There
  are no categories.
- **A built-in service, `defineNotificationsService()`.** It needs no option and brings the inbox, the
  preferences, the devices, their tables and the live channel. The folder decides its name, so an
  application that already has a `notifications` service can mount it under another name.
- **It is built on the import path, not on new special cases.** RelKit ships the service inside the
  `relkit` package as a built export, and `defineNotificationsService` mounts it the way `importService`
  mounts a package. Its functions, entities, channel and migrations need no wiring of their own in the
  compiler. The owner chose the all-in-`relkit` shape; this is how it avoids repeating the thirty or so
  places that name Better Auth.
- **An inbox that needs no vendor.** It uses the application's database. Live updates use the Redis the
  application's channels use; `inbox: { live: false }` turns them off, and the client polls instead.
- **Push as a provider category**: `providers: { push: { default: fcm() } }`. One new capability, `push`.
  Two adapters ship, each calling its provider with `fetch`: `@relkit/fcm` (RelKit holds the devices) and
  `@relkit/onesignal` (the provider holds them).
- **A small contract for push adapters** in `relkit/notifications/provider`: one `send` that answers with
  one of four outcomes, and three more methods that an adapter has only when it declares them. RelKit
  keeps rendering, preferences, devices, retries and pruning. Novu and Web Push each get an adapter sheet,
  not an adapter.
- **The provider's own send options.** `channels.push.provider` takes the provider's request fields in the
  provider's names, typed by the adapter: Android channels, sounds, badges, buttons, hosted templates, a
  send time. Nothing is renamed, so the provider's reference is the documentation.
- **Broadcasts and groups.** `broadcast: true` makes a notification one push to the provider's own
  audience: `send({ to: { provider: { topic: "news" } } })` for an FCM topic or a OneSignal segment, or
  `send({ to: { group: "depot-cairo" } })`. `addToGroup` and `removeFromGroup` say who is in a group, and
  RelKit keeps the FCM topic or the OneSignal tag in step, under a prefix of the entry. A broadcast is push alone: no inbox row and no
  preference.
- **Four smaller additions from the provider review.** Every language goes to a provider that holds the
  devices. `cancel(id)` takes a notification back. `removeUser` deletes what the service holds of an
  account. A browser signs in to OneSignal with a token the server signs.
- **The last of these is a security fix.** The first draft signed a browser in to OneSignal with a bare
  user ID, so anybody who knew another user's ID could receive that user's pushes. A OneSignal entry now
  needs an identity key where it sends.
- **Delivery from a table, by a worker in the application's server.** `send` writes the notification and
  its deliveries in the caller's transaction; the worker claims due rows. Push needs no job service, works
  on Postgres, MySQL and SQLite, and can wait: `push: { after: "2 minutes", unless: "seen" }`.
- **A second local outbox.** `relkit dev` and tests store every push and send nothing. `relkit dev
--send-push` sends. This widens the rule that the email outbox is the only local stand-in.
- **Three hooks in `@relkit/client/react`**: `useNotifications`, `useNotificationPreferences` and
  `usePush`. Each takes `api.notifications` from the application, so they are typed and follow whatever
  name the service has. `@relkit/fcm/client` and `@relkit/onesignal/client` hold the browser half.
- **Two fixes the hooks need.** `useChannel` gains `enabled`. `useInfiniteRoute` puts its input in the
  cache key; today two lists of one route share one cache entry.
- **CLI.** `relkit add notification <name>` writes the descriptor and, the first time, the service and its
  route files. `--provider fcm|onesignal` adds the `push` entry and, for OneSignal, the identity route.
- **Inspector.** One page, Notifications: preview from the examples, a confirmed test send, the outbox and
  the deliveries.
- **Testing.** `app.notifications.sent()`, `.inbox(userId)` and `.deliver()`, a push fake, and a public
  conformance suite for push adapters.

Everything new is **Labs** and carries `@experimental`. Nothing here is breaking.

Not in this change: Novu, Web Push, Expo and APNs adapters; React Native (the client cannot run there in
production today, see design D15); email or SMS as a channel of a notification; an inbox row for each
member of a group; one provider call for many users of one send; an audience engine, campaigns or a
scheduler of RelKit's own; one switch for several notifications; digests, quiet hours and frequency caps
of RelKit's own; provider failover; delivery receipts; notifications inside an exported service; MongoDB;
ready-made interface components. Design D20 names the shapes that leave room for these, and D27 lists
what stays with each provider's own API.

## Capabilities

### New Capabilities

- `notifications`: the `defineNotification` descriptor, preferences, `send` and `cancel`, broadcasts, the
  built-in service with its inbox, access rules and retention, groups, removing a user, the live channel,
  the client hooks and the test helpers.
- `push-delivery`: the push adapter contract, its outcomes and what an adapter declares, devices, the
  delivery worker with waiting, retries and pruning, provider options, audiences, groups at the provider,
  languages, the signed identity, the local push outbox, and the Firebase and OneSignal adapters.

### Modified Capabilities

- `application-configuration`: `providers` gains the category `push`; the local push outbox is the second
  stand-in; a push entry's variables are needed only where it sends.
- `public-authoring`: `dependencies` gains `notifications`; a push connection, its provider options and
  its audience are typed from the application.
- `compiler-graph`: notifications are discovered, registered and drawn as nodes with edges; the checks of
  a notification and its service.
- `domain-services`: a built-in service is mounted like an import.
- `realtime`: `useChannel` can be switched off with `enabled`.
- `http-runtime`: a paged route query is cached by its input.
- `cli-scaffolding`: the add surface gains `notification`.
- `provider-authoring-kit`: the push conformance suite, guide, starter and adapter sheets.
- `development-inspector`: the Notifications page and the actions `notification.preview` and
  `notification.send`.
- `exported-services`: an exported service that has a notification is refused with a code.
- `package-distribution`: two adapter packages and the entries they add.

## Impact

- **Code:** `packages/relkit` (a new `notifications` area with the built-in service, the `push` capability
  and category, the dependency kind, the local outbox, Inspector action types, diagnostics),
  `packages/cli` (discovery, registry, manifest, checks, the generated server's worker, scaffolding,
  rename, editor), `packages/client` (three hooks, two fixes), `packages/testing`, `packages/inspector`
  and `apps/inspector`.
- **New packages:** `@relkit/fcm` and `@relkit/onesignal` under `integrations/packages`. `firebase` is an
  optional peer of `@relkit/fcm`, for its `./client` entry only.
- **Samples:** `examples/commerce` sends `orders.orderShipped` to its inbox and to push and gains one
  migration. Its data and applied migrations stay.
- **Docs:** a `build/notifications` section, two integration pages, the guide "Author a push adapter", an
  error page per new code, the Labs rows in `scripts/maturity-features.ts`, and the `relkit` skill with
  its template copies.
- **Contributor kit:** `templates/push-provider-starter` and sheets under `docs/specs/push-adapters/`.
- **Budgets:** the new check work runs after the check cache lookup; `start-unchanged` and
  `build-unchanged` stay within one second.
- **Order:** this change starts from `main` after `add-exported-services` is merged, because it uses that
  change's import path. `add-payload-content-service` edits the same add-command requirement; whichever
  lands second reconciles the list.
