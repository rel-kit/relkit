# RelKit push provider starter

A push adapter to copy, rename and point at your own provider. It builds, tests and packs as is: an
in-memory adapter with the two entries every RelKit provider has, groups as one optional operation,
and the push conformance suite from `@relkit/testing`.

The push adapter contract (`relkit/notifications/provider`) is Labs: it can change in any release
until notifications move to Core.

- `src/index.ts` is the authoring entry. `starterPush()` returns the descriptor an application puts
  under `providers.push` in `relkit.config.ts`; it is data only. `starterPushBehavior` declares who
  holds the devices and what the adapter does beyond `send`. `StarterPushFields` types
  `channels.push.provider` of a notification, and `StarterPushAudience` types the provider's own
  audiences.
- `src/runtime.ts` is the runtime entry. `createStarterPushProvider()` implements `send` and `sync`,
  and `runtimeIntegration` registers it for the adapter id the descriptor names. `outcomeOf()` turns
  the provider's answer into what RelKit does next: it tries again, removes the device, or records
  that the push was refused.
- `src/service.ts` is the provider itself, in memory. `src/http.ts` is the same service over `fetch`:
  pass `httpService({ baseUrl, headers })` as `service` to reach a real API.
- `package.json` declares both entries under `relkit.integration`, so RelKit finds the runtime entry
  without importing your package at check time. Keep the name in the form `relkit-<name>` or
  `@<scope>/relkit-<name>`: `relkit check` reads integration metadata only from packages named that
  way (and from `relkit` and `@relkit/*`).
- `tests/conformance.test.ts` runs `@relkit/testing/push-conformance`, one test per case, with a
  service that answers what each case asks for. The suite tests every operation the behavior declares
  and skips the others.

```sh
bun install
bun test
bun run build
bun pm pack
```

Install the packed file into an app (`bun add ./relkit-push-provider-starter-0.1.0.tgz`) and add it
to `providers.push`:

```ts title="relkit.config.ts"
import { defineApp, defineEnv } from "relkit/config";
import { starterPush } from "relkit-push-provider-starter";

export default defineApp({
  env: defineEnv({}),
  providers: { push: { default: starterPush({ appUrl: "https://shop.example" }) } },
});
```

`relkit dev` keeps every push in the local outbox; `relkit dev --send-push` and `relkit start` send
through the adapter.
