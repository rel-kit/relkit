/** Codes of notifications and the notifications service, from `relkit check` and from `send`. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const notificationCodes = [
  {
    code: "RELKIT_NOTIFICATION_APP_URL_MISSING",
    title: "Push has no address to open",
    happened:
      "A push has a path as its `url`, and its entry in `providers.push` has no `appUrl`, so tapping the push opens no page.",
    fix: "Set `appUrl` of the entry to your application's address.",
  },
  {
    code: "RELKIT_NOTIFICATION_SERVICE_MISSING",
    title: "A notification has no service to deliver it",
    happened:
      "The application defines a notification and no service calls `defineNotificationsService`. That service holds the inbox and each user's choices, so nothing can be sent without it.",
    fix: "Create `src/services/notifications/service.ts` with `export const notifications = defineNotificationsService();`, imported from `relkit/notifications`. `relkit add notification <name>` writes that file and its routes beside a new notification. Then create and apply its tables with `relkit db migrate create` and `relkit db migrate up`.",
  },
  {
    code: "RELKIT_NOTIFICATION_SERVICE_DUPLICATE",
    title: "The notifications service is mounted twice",
    happened:
      "Two service folders call `defineNotificationsService`. An application has one inbox per user, so it mounts the service once. The message names both folders.",
    fix: "Keep the folder whose tables hold your data and remove the other. The tables carry the folder's name as a prefix, such as `notifications_items`.",
  },
  {
    code: "RELKIT_NOTIFICATION_PREFERENCE",
    title: "A notification's preference contradicts its options",
    happened:
      'A notification has `preference: "optIn"`, which keeps push off until the user turns it on. It also has push off, which leaves nothing to turn on, or `urgency: "timeSensitive"`, which is for a message the user waits for.',
    fix: 'Turn on `push` in its `channels` and remove the urgency, or remove `preference: "optIn"`.',
  },
  {
    code: "RELKIT_NOTIFICATION_CHANNELS",
    title: "A notification's channels cannot work",
    happened:
      "A notification has no channel on, or it sets `unless` on push and has its inbox off. `unless` skips the push when the user already saw or read the notification, and it reads that from the inbox.",
    fix: "Turn on `inbox` or `push` in its `channels`. Without an inbox, remove `unless`.",
  },
  {
    code: "RELKIT_NOTIFICATION_BROADCAST",
    title: "A broadcast has an option it cannot have",
    happened:
      "A notification has `broadcast: true`, which hands one push to an audience the provider holds. RelKit does not know who is in it, so a broadcast has no inbox, no `preference`, no `after` and no `unless`, and its push is always on. Its push entry also needs an adapter that sends to audiences. The message names the option or the entry.",
    fix: "Remove the option the message names. For an inbox or a choice of the user, remove `broadcast: true` and send to user IDs. For an entry without audiences, name another one with `connection`.",
  },
  {
    code: "RELKIT_NOTIFICATION_GROUP",
    title: "A group's name or its users cannot be used",
    happened:
      "`addToGroup`, `removeFromGroup` or `to: { group }` of a broadcast got a name that a push provider cannot hold: a group's name has 1 to 100 of the characters `a-z`, `A-Z`, `0-9`, `-`, `_`, `.` and `~`, and is not `.` or `..`. Or `addToGroup` or `removeFromGroup` got no user, more than 500, or one without a usable ID. Nothing was stored. The message says which it was and names neither the group nor a user. From `addToGroup` and `removeFromGroup` a handler gets it as the error `groupNotAccepted` of the notifications service, with status 422.",
    fix: "Name the group with those characters, such as `depot-cairo`. Take each user's ID from your auth service: one has at most 255 characters. For more than 500 users, call the function once per 500.",
  },
  {
    code: "RELKIT_NOTIFICATION_SERVER_ONLY",
    title: "A function that is only for handlers can be called from outside",
    happened:
      "`addToGroup`, `removeFromGroup` and `removeUser` of the notifications service take the user from their input. The application names one where a caller outside a handler reaches it: in a route, in a tool, or in the `functions` list of a service. That lets whoever reaches it change any user's groups or remove any user. The message names the file and the function.",
    fix: "Call it from a function of the application that decides who may do it: list it under `dependencies.functions`, and name your function in the route or the tool.",
  },
  {
    code: "RELKIT_NOTIFICATION_DATABASE",
    title: "The notifications service has no database it can use",
    happened:
      "The notifications service stores its tables in a database service on Postgres, MySQL or SQLite, and the application has none, or the entry its `database` option names is on another driver, such as MongoDB.",
    fix: 'Add a database service with `relkit add database`, on a `postgres()`, `mysql()` or `sqlite()` entry. With several entries, name one: `defineNotificationsService({ database: "main" })`.',
  },
  {
    code: "RELKIT_NOTIFICATION_AUTH",
    title: "The notifications service has no sign-in to read the user from",
    happened:
      "Each function of the inbox takes the user from the session, never from the caller, and the application has no auth service. The message names the notifications service.",
    fix: "Add sign-in with `relkit add auth`, or remove the notifications service.",
  },
  {
    code: "RELKIT_NOTIFICATION_RECIPIENTS",
    title: "A notification was sent to nobody, or to too many users",
    happened:
      "`send` got a `to` that is not a user ID or a list of 1 to 500 of them: an empty list, a longer one, or a user without an ID. For a broadcast it was no audience, or one its push entry cannot send to. Nothing was stored for any user. The message says how many there were and names no user.",
    fix: "Give `to` the user's ID, or a list of 1 to 500 IDs. For more users, call `send` once per 500 users, from a job. If the ID was empty, check where the handler reads it. Give a broadcast `{ group }`, or `{ provider }` with an audience of the provider's own.",
  },
  {
    code: "RELKIT_NOTIFICATION_TOO_LONG",
    title: "A user's ID or an idempotency key is too long",
    happened:
      "`send` got a user's ID in `to`, or an `idempotencyKey`, with more than 255 characters, which is what its column holds on every database. Nothing was stored for any user. The message names the field and never holds its value.",
    fix: "Give `to` the ID your auth service gives the user. Make the `idempotencyKey` from the ID of what happened, such as `order-shipped:ord_1042`, or hash a longer one.",
  },
  {
    code: "RELKIT_NOTIFICATION_CONTENT",
    title: "A notification's content cannot be sent",
    happened:
      "`content` of a notification threw, returned a promise, or returned a field a channel cannot show: a missing or blank `title`, a `url` that is neither a path that begins with one `/` nor an `https:` address, an `imageUrl` that is not an `https:` address, or a `data` value that is not text. A function in `channels.push` for `collapseKey` or `provider` fails the same way. Nothing was stored. The message names the notification, the channel and the field, and never holds the text.",
    fix: "Fix the option the message names in the notification's file. Write a link into the application as a path, such as `/orders/ord_1042`.",
  },
  {
    code: "RELKIT_NOTIFICATION_PROVIDER_OPTION",
    title: "A notification writes a provider field that RelKit sets",
    happened:
      "`provider` of a notification's push holds a field that says who gets the message, or that RelKit fills in itself, such as the device's token or the title. `relkit check` reports it for a value, and `send` for a function of the input, before anything is stored. The message names the notification, the field and the entry.",
    fix: "Remove the field from `provider`. Say who gets the notification in `to` of `send`.",
  },
  {
    code: "RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE",
    title: "A push is larger than a push service accepts",
    happened:
      "The title, body, link, `data` and `provider` fields of a push are more than 3,000 bytes together, or for a broadcast more than the adapter allows for an audience. Push services refuse a message over 4,096 bytes with their own fields included, and some take half of that for an audience. Nothing was stored for any user, in the inbox either. The message names the notification, the language and the size, and never holds the text.",
    fix: "Send IDs in `data` and let the client load the rest, or shorten `content` for the channel `push`: it gets the channel as `channel`.",
  },
  {
    code: "RELKIT_NOTIFICATION_CONNECTION_REFUSED",
    title: "A push provider refuses the entry",
    happened:
      "The provider of an entry in `providers.push` refused the whole entry, such as for a wrong key or a key without the right to send. The server stops sending through that entry for five minutes and then tries again. No device is removed. The pushes wait, and one expires only if its `ttl` passes. The message names the entry.",
    fix: "Check the entry's variables and what its key may do at the provider, then restart the server. RelKit sends the waiting pushes when the provider accepts the key.",
  },
  {
    code: "RELKIT_NOTIFICATION_SYNC_FAILED",
    title: "A push provider did not take a change of a group or a user",
    happened:
      "RelKit carries each change of a group to the push provider, and a removed user or a cancelled message where the provider has a call for it. One of these calls was refused, or failed six times, and is not made again. The provider still has what it had before. The message names the entry, the kind of call and the group, and gives the provider's reason. It holds no address and no user.",
    fix: "Fix what the reason names, such as a permission of the entry's key. For a group, call `addToGroup` or `removeFromGroup` again: each makes the calls again for the devices the user has now. For a removed user, remove the user at the provider: RelKit no longer has the devices to take out of a group. A cancelled message cannot be called back again.",
  },
  {
    code: "RELKIT_NOTIFICATION_IDENTITY",
    title: "A push provider believes any browser that names a user",
    happened:
      "An entry of `providers.push` has `identityKey: false`, so RelKit signs no proof of who a browser belongs to. A page can then sign in at the provider as any user whose ID it knows and get that user's pushes. The server says so at each start. The message names the entry.",
    fix: "Set the entry's identity key from the provider's dashboard and remove `identityKey: false`. Then turn the check on at the provider.",
  },
  {
    code: "RELKIT_DEV_SEND_PUSH_NO_ENTRY",
    title: "--send-push has no push entry to send through",
    happened:
      "`relkit dev --send-push` sends pushes through the push entry in `providers`, and the application has none. The server did not start.",
    fix: "Add an entry under `providers.push` in `relkit.config.ts`, or let `relkit add notification <name> --provider fcm` add it. Or run `relkit dev` without `--send-push` to keep pushes in the local outbox.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
