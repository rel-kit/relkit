# Realtime channels

Use a channel to notify connected clients about a change. Keep the authoritative state in a route or database query; use channel events to refresh or update that state. Application events deliver backend work, while channels deliver live client updates.

## `defineChannel`

Create `src/services/announcements/channels/announcements.channel.ts`:

```ts
import { defineChannel } from "relkit/realtime";
import { z } from "zod";

const announcements = defineChannel({
  id: "announcements.feed",
  params: z.object({}),
  events: { posted: z.object({ message: z.string(), postedAt: z.string() }) },
  client: { public: true },
  replay: { retentionMs: 300_000, maxEvents: 1_000 },
});

export default announcements;
```

`params` selects a partition, `events` validates named payloads, and `client` controls browser exposure. Omit `client` for backend-only channels. Use `client: { authorize: async (params, context) => ... }` for protected partitions and verify access to the specific resource, not merely that a session exists. `presence: "count"` adds connection counts. A channel with no events must declare presence.

## Publish and subscribe

After the application change succeeds, publish one validated event from a backend function:

```ts
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import announcements from "@app/services/announcements/channels/announcements.channel.js";

export default defineFunction({
  id: "announcements.post",
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ accepted: z.literal(true) }),
  dependencies: { channels: { announcements } },
  handler: async ({ message }, ctx) => {
    await ctx.channels.announcements.trigger({}, "posted", {
      message,
      postedAt: new Date().toISOString(),
    });
    return { accepted: true as const };
  },
});
```

The `trigger()` receipt confirms the provider accepted the append; it does not prove delivery to every browser. If a database write and publication must be atomic, use an outbox in the database transaction. A retryable publish can pass a RelKit-issued `idempotencyKey` as the fourth argument.

In a React client with `@relkit/client`, subscribe using the generated channel registry. Channels keep their declared ID; routes come from the generated `api` object, named after their target function ID in camelCase. This example assumes a `GET /announcements` route that targets `announcements.get-announcements`:

```tsx
"use client";

import { api } from "@relkit/client";
import { useChannel, useRoute } from "@relkit/client/react";

export default function Announcements() {
  const announcements = useRoute(api.announcements.getAnnouncements, { input: {} });
  const channel = useChannel("announcements.feed", {
    params: {},
    on: { posted: () => void announcements.refetch() },
    onCaughtUp: async () => {
      await announcements.refetch();
    },
    onGap: async () => {
      await announcements.refetch();
    },
  });

  return <p>Channel: {channel.status}</p>;
}
```

Load authoritative state through a route before relying on updates. `onGap` must restore it when replay cannot bridge a disconnect. `channel.status` and `channel.caughtUp` report connection and recovery state. `useRealtime()` is the lower-level subscription manager; a channel descriptor's `getPresence(params)` reads presence when declared.

## Provider and verification

Channels use a `cache` entry in `relkit.config.ts`; the same Redis also serves caches and agent state. Without one, `relkit check` fails with `RELKIT_APP_STORE_REQUIRED`. The relevant configuration is:

```ts
import { defineApp } from "relkit/config";
import { redis } from "@relkit/redis";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  cache: { default: redis() }, // REDIS_URL
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000 },
});
```

Merge the entry into an existing `defineApp` while preserving its other entries and settings. A channel uses the entry `default`, or the only `cache` entry; name another with `connection`, such as `defineChannel({ id: "announcements.feed", connection: "live", ... })` for `cache: { default: redis(), live: redis() }`. Redis fans events out across application instances and keeps replay under the entry's key; its persistence and the channel's `replay` settings determine recovery guarantees. For development, run `bun run relkit docker`, then `docker compose up -d`, which starts Redis and writes `REDIS_URL` to `.env.local`. Run `bun run check`, `bun run typecheck`, then test publication, browser subscription, reconnect, and gap recovery.

Inspection is optional. Run `relkit add inspector` to enable the authenticated backend bridge (`inspector: { enabled: true }`) and install the separate `@relkit/inspector` package locally, then start it with `relkit inspector`. Its UI defaults to port `3210`; change it with `--port`. The app's `inspector.connection.host/port` settings configure only the bridge. See the [Inspector setup](https://relkit.dev/docs/modules/operations/inspector) for prerequisites and history ownership.

The current `relkit add` kinds do not include `channel`. Create the descriptor in the app source, and add the `cache` entry and the `@relkit/redis` dependency yourself when the app has none.
