/** Not run by `test:types`: `push-entry-type-errors.test.ts` compiles it and reads the errors. */
import { defineApp, defineEnv } from "relkit/config";
import { defineNotification, type NotificationClientFor } from "relkit/notifications";
import { z } from "zod";
import type { PushAbilityOf } from "../../../packages/relkit/src/notifications/push-options.types.js";
import { fullPush } from "../registry-push/adapters.js";
import "../registry-push/registry.js";

const input = z.object({ orderId: z.string() });
const content = () => ({ title: "Shipped" });

export const audiences = defineNotification({
  input,
  content,
  broadcast: true,
  channels: { push: { connection: "plain" } },
});
export const groups: PushAbilityOf<"plain", "groups"> = true;
const toWide = defineNotification({
  input,
  content,
  broadcast: true,
  channels: { push: { connection: "wide" } },
});
declare const wide: NotificationClientFor<typeof toWide>;
export const groupOfWide = wide.send({ to: { group: "staff" }, input: { orderId: "ord_1" } });
export const languages: PushAbilityOf<"plain", "languages"> = true;
export const cancel: PushAbilityOf<"plain", "cancel"> = true;
export const forget: PushAbilityOf<"plain", "forget"> = true;
export const identity: PushAbilityOf<"plain", keyof { identity: true }> = true;
export const fields = defineNotification({
  input,
  content,
  channels: { push: { connection: "plain", provider: { thread_id: "a" } } },
});
export const owned = defineNotification({
  input,
  content,
  channels: { push: { provider: { app_id: "app" } } },
});
export const foreign = defineNotification({
  input,
  content,
  channels: { push: { provider: { channel_id: "orders" } } },
});
export const unknownEntry = defineNotification({
  input,
  content,
  channels: { push: { connection: "marketing" } },
});
export const wrongCategory = defineApp({
  env: defineEnv({}),
  providers: { email: { main: fullPush() } },
});
export const unknownCategory = defineApp({
  env: defineEnv({}),
  providers: { pushes: { main: fullPush() } },
});
