/** `connection`, `provider` and `broadcast` of a notification, typed by the entry that sends it. */
import { defineApp, defineEnv } from "relkit/config";
import { defineNotification } from "relkit/notifications";
import type { PushEntriesOf, PushEntry } from "relkit/notifications/provider";
import { z } from "zod";
import { fullPush, plainPush } from "./adapters.js";
import "./registry.js";

const input = z.object({ orderId: z.string() });
const content = () => ({ title: "Shipped" });

// The registry carries what each entry's adapter declares, with its literal types.
type Entries = Relkit.PushEntries;
const keys: (keyof Entries)[] = ["default", "plain"];
const full: PushEntry<"full-push"> = null! as Entries["default"];
const maxBytes: 3000 = null! as Entries["default"]["behavior"]["audiences"]["maxBytes"];
const audience: { readonly segment: string } = null! as Entries["default"]["audience"];
// @ts-expect-error the job service is not a push entry
type NotPush = Entries["queue"];
void [keys, full, maxBytes, audience];

// The earlier flat map gives the same entry, keyed by its name.
const flat = defineApp({ env: defineEnv({}), providers: { push: plainPush() } });
const flatKey: keyof PushEntriesOf<typeof flat> = "push";
void flatKey;

// `connection` takes the entries that serve push.
defineNotification({ input, content, channels: { push: { connection: "plain" } } });
// @ts-expect-error the job service sends no push
defineNotification({ input, content, channels: { push: { connection: "queue" } } });
// @ts-expect-error no entry has this name
defineNotification({ input, content, channels: { push: { connection: "marketing" } } });

// Without `connection` the entry `default` types the provider's fields, as a value or a function.
defineNotification({
  input,
  content,
  channels: { push: { provider: { ios_badgeCount: 1, raw: { newest_field: true } } } },
});
defineNotification({
  input,
  content,
  channels: { push: { provider: ({ orderId }) => ({ thread_id: orderId }) } },
});
defineNotification({
  input,
  content,
  // @ts-expect-error a field of another provider
  channels: { push: { provider: { android: { notification: { channel_id: "orders" } } } } },
});
defineNotification({
  input,
  content,
  // @ts-expect-error a field RelKit sets
  channels: { push: { provider: { app_id: "app" } } },
});
defineNotification({
  input,
  content,
  // @ts-expect-error a field RelKit sets, beside one of the provider's
  channels: { push: { provider: () => ({ ios_badgeCount: 1, filters: [] }) } },
});
defineNotification({
  input,
  content,
  // @ts-expect-error `plain-push` has no fields of its own
  channels: { push: { connection: "plain", provider: { thread_id: "a" } } },
});

// A broadcast needs an entry that declares audiences.
defineNotification({ input, content, broadcast: true });
defineNotification({
  input,
  content,
  // @ts-expect-error `plain-push` declares no audiences
  broadcast: true,
  channels: { push: { connection: "plain" } },
});

// An application's adapters go in the category of their capability.
defineApp({
  env: defineEnv({}),
  providers: {
    // @ts-expect-error a push service goes in providers.push
    email: { main: fullPush() },
  },
});
