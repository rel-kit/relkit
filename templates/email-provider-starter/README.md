# RelKit email provider starter

An email adapter to copy, rename and point at your own provider. It builds, tests and packs as is:
an in-memory adapter with the two entries every RelKit provider has, every operation of the email
adapter contract, and the email conformance suite from `@relkit/testing`.

The email adapter contract (`relkit/emails/provider`) is Labs: it can change in any release until
emails move to Core.

- `src/index.ts` is the authoring entry. `starterEmail()` returns the descriptor an application puts
  under `providers` in `relkit.config.ts`; it is data only. `starterEmailCapabilities` declares what
  the adapter does beyond `send`, and `StarterEmailExtras` types the `provider` option of `send`.
- `src/runtime.ts` is the runtime entry. `createStarterEmailProvider()` implements `send`,
  `sendBatch`, `get`, `update` and `cancel`, and `runtimeIntegration` registers it for the adapter
  id the descriptor names.
- `src/http.ts` is a JSON helper for a provider's API over `fetch`: an answer outside 2xx becomes
  `EmailProviderError` with the provider's status.
- `package.json` declares both entries under `relkit.integration`, so RelKit finds the runtime entry
  without importing your package at check time. Keep the name in the form `relkit-<name>` or
  `@<scope>/relkit-<name>`: `relkit check` reads integration metadata only from packages named that
  way (and from `relkit` and `@relkit/*`).
- `tests/conformance.test.ts` runs `@relkit/testing/emails-conformance`, one test per case, with a
  store that fails on demand for the failure cases.

```sh
bun install
bun test
bun run build
bun pm pack
```

Install the packed file into an app (`bun add ./relkit-email-provider-starter-0.1.0.tgz`) and add
it to `providers`:

```ts title="relkit.config.ts"
import { defineApp, defineEnv } from "relkit/config";
import { starterEmail } from "relkit-email-provider-starter";

export default defineApp({
  env: defineEnv({}),
  providers: { email: starterEmail({ from: "Acme <hello@acme.dev>" }) },
});
```

`relkit dev` sends every email to the local outbox; `relkit dev --send-emails` and `relkit start`
send through the adapter.

The full walkthrough is the guide "Author an email adapter":
https://relkit.dev/docs/integrations/author-an-email-adapter
