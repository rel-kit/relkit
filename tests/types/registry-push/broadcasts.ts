/** `to` of a broadcast, typed by the entry that sends it, and of every other notification. */
import { defineNotification, type NotificationClientFor } from "relkit/notifications";
import { z } from "zod";
import "./registry.js";

const input = z.object({ slug: z.string() });
const content = () => ({ title: "A new post" });
const newPost = defineNotification({ input, content, broadcast: true });
const shipped = defineNotification({ input, content });

declare const broadcast: NotificationClientFor<typeof newPost>;
declare const personal: NotificationClientFor<typeof shipped>;
const post = { slug: "release" };

// The entry `default` has groups, and audiences of its own.
const { id, duplicate, channels } = await broadcast.send({ to: { group: "staff" }, input: post });
const receipt: [string, boolean, string] = [id, duplicate, channels.push];
void receipt;
await broadcast.send({
  to: { provider: { segment: "Subscribed Users" } },
  input: post,
  idempotencyKey: "post/release",
  locale: "ar",
});

// @ts-expect-error a broadcast is not sent to a user
await broadcast.send({ to: "user_1", input: post });
// @ts-expect-error nor to a list of them
await broadcast.send({ to: ["user_1"], input: post });
// @ts-expect-error an audience of another provider
await broadcast.send({ to: { provider: { topic: "news" } }, input: post });
// @ts-expect-error a group or an audience, not both
await broadcast.send({ to: { group: "staff", provider: { segment: "All" } }, input: post });
// @ts-expect-error a field the input lacks
await broadcast.send({ to: { group: "staff" }, input: { title: "Release" } });

await personal.send({ to: "user_1", input: post });
// @ts-expect-error an audience is for a broadcast
await personal.send({ to: { group: "staff" }, input: post });
// @ts-expect-error an audience is for a broadcast
await personal.send({ to: { provider: { segment: "All" } }, input: post });
