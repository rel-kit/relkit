/** Codes of notifications and the notifications service, from `relkit check` and from `send`. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const notificationCodes = [
  {
    code: "RELKIT_NOTIFICATION_SERVICE_MISSING",
    title: "A notification has no service to deliver it",
    happened:
      "The application defines a notification and no service calls `defineNotificationsService`. That service holds the inbox and each user's choices, so nothing can be sent without it.",
    fix: "Create `src/services/notifications/service.ts` with `export const notifications = defineNotificationsService();`, imported from `relkit/notifications`. Then create and apply its tables with `relkit db migrate create` and `relkit db migrate up`.",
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
      "`send` got a `to` that is not a user ID or a list of 1 to 500 of them: an empty list, a longer one, or a user without an ID. Nothing was stored for any user. The message says how many there were and names no user.",
    fix: "Give `to` the user's ID, or a list of 1 to 500 IDs. For more users, call `send` once per 500 users, from a job. If the ID was empty, check where the handler reads it.",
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
      "`content` of a notification threw, returned a promise, or returned a field a channel cannot show: a missing or blank `title`, a `url` that is neither a path that begins with one `/` nor an `https:` address, an `imageUrl` that is not an `https:` address, or a `data` value that is not text. Nothing was stored. The message names the notification, the channel and the field, and never holds the text.",
    fix: "Fix `content` in the notification's file. Write a link into the application as a path, such as `/orders/ord_1042`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
