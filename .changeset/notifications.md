---
"relkit": minor
"@relkit/cli": minor
"@relkit/client": minor
"@relkit/testing": minor
"@relkit/inspector": minor
"create-relkit": minor
---

Labs: tell a user that something happened, in an inbox your database holds and as a push to their devices. `defineNotification` describes a notification and `defineNotificationsService` adds its tables, functions and live inbox. `context.notifications.orders.orderShipped.send({ to, input })` joins the transaction you have open, so a rollback sends nothing; `cancel` takes one back. Users choose what they get, and a broadcast sends one push to a group or to an audience of the push provider. In React, `useNotifications` shows the inbox, `useNotificationPreferences` the choices, and `usePush` turns push on in a browser. `relkit add notification <name> --provider fcm` (or `onesignal`) writes the files. `relkit dev` keeps pushes in a local outbox until you pass `--send-push`, `app.notifications` reads and delivers them in a test, and the Inspector has a Notifications page with a preview, a test send and the deliveries. See [Notifications](https://relkit.dev/docs/build/notifications).
