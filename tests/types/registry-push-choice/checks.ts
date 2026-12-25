/** Two push entries, neither keyed `default`: until a notification names one, its provider's fields
 * are open, and `relkit check` asks for the name. */
import { defineApp, defineEnv, type ApplicationConnectionsOf } from "relkit/config";
import { defineNotification } from "relkit/notifications";
import type { PushEntriesOf } from "relkit/notifications/provider";
import { z } from "zod";
import { fullPush, plainPush } from "../registry-push/adapters.js";

const app = defineApp({
  env: defineEnv({}),
  providers: { push: { first: fullPush(), second: plainPush() } },
});
type App = typeof app;

declare global {
  namespace Relkit {
    interface ApplicationConnections extends ApplicationConnectionsOf<App> {}
    interface PushEntries extends PushEntriesOf<App> {}
  }
}

const input = z.object({ orderId: z.string() });
const content = () => ({ title: "Shipped" });

defineNotification({ input, content, channels: { push: { provider: { anything: 1 } } } });
defineNotification({
  input,
  content,
  channels: { push: { connection: "first", provider: { thread_id: "a" } } },
});
defineNotification({
  input,
  content,
  // @ts-expect-error the named entry's provider has no such field
  channels: { push: { connection: "first", provider: { anything: 1 } } },
});
