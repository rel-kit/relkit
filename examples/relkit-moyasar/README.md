# relkit-moyasar

Takes card payments through [Moyasar](https://moyasar.com). A RelKit package, made with
`create-relkit --export`, that exports one service: `moyasar`.

Exported services are Labs: they can change in any release.

## Import it

In an application:

```sh
relkit add service payments --from relkit-moyasar
```

[`examples/commerce`](../commerce) imports it as `payments`:

- `src/services/payments/service.ts` imports it and writes the `getCustomer` hook.
- `src/services/orders/functions/checkout.function.ts` charges an order.
- `orders.markPaid` runs on `payments.paid`.

## What it exports

| Member                    | Does                                                                           |
| ------------------------- | ------------------------------------------------------------------------------ |
| `moyasar.createPayment`   | Charges a card token through Moyasar's `/payments` API with Basic auth.        |
| `moyasar.refund`          | Refunds a paid payment, in full or in part.                                    |
| `moyasar.getPayment`      | Reads a payment as last recorded, or `null`.                                   |
| `moyasar.handleWebhook`   | Handles a webhook delivery. See below.                                         |
| `moyasar.verifySignature` | Middleware. Checks the webhook signature. Suggested mount: `/moyasar/webhook`. |
| `Payment`, `WebhookEvent` | Entities.                                                                      |

- `createPayment` charges an order once: a retry returns the first payment, through the
  `idempotency` cache. A decline fails with `moyasar.declined`.
- `handleWebhook` records each delivery once in `WebhookEvent`, sets the payment's status and
  publishes `moyasar.paid` or `moyasar.failed`. A paid payment is also saved as JSON in the
  `receipts` bucket.
- `verifySignature` answers 401 unless `x-moyasar-signature` is the HMAC-SHA256 hex of the body
  bytes, keyed with `MOYASAR_WEBHOOK_SECRET`.

| Prop          | Default | Is                                                 |
| ------------- | ------- | -------------------------------------------------- |
| `currency`    | `"SAR"` | The currency of every payment.                     |
| `callbackUrl` | none    | Where Moyasar sends the customer after 3-D Secure. |

| Hook          | Required | Shape                              |
| ------------- | -------- | ---------------------------------- |
| `getCustomer` | Yes      | `{ orderId }` to `{ name, email }` |

| Variable                 | Kind   | Default                      |
| ------------------------ | ------ | ---------------------------- |
| `MOYASAR_SECRET_KEY`     | Secret | none                         |
| `MOYASAR_WEBHOOK_SECRET` | Secret | none                         |
| `MOYASAR_API_URL`        | URL    | `https://api.moyasar.com/v1` |

Needs a cache, a bucket and a database on `sqlite`, `postgres` or `mysql`.

The `x-moyasar-signature` header is this example's own scheme, for its local fake. Moyasar's real
webhooks carry a `secret_token` field in the body instead, so a production adapter checks that.

## Commands

```sh
bun install
bun run dev
bun run test
bun run check
bun run typecheck
bun run build
```

`bun run dev` runs the package's own project with the `dev` values from `export.ts`. That project
and its route are for development and tests only: importers get neither, and never get the `dev`
values.

`bun run test` runs against a local fake of Moyasar (`tests/fake-moyasar.ts`) on `127.0.0.1`. It
never reaches the network.

`bun run build` writes the library and its contract to `dist/`. `relkit` is a peer dependency: the
importing application supplies it.

## Files

The service lives in `src/services/moyasar/`. `export.ts` exports it with its props, hook and
`dev` values. `src/index.ts` re-exports it.

## Next steps

- [Export a service](https://relkit.dev/docs/build/services/export)
- [Import a service](https://relkit.dev/docs/build/services/import)
