# my-app

A RelKit TypeScript/Bun API project with greeting, echo, and order routes.
Functions own the application handlers; routes describe transport mapping and
responses. Each descriptor is named by its service and file, routes name the
function they call, and `createOrder` calls `orders.priceOrder` by name.

## Commands

```sh
bun install
bun run dev
bun run test
bun run check
bun run typecheck
bun run build
```

The example routes are `GET /hello?name=RelKit`, `POST /echo` with a JSON
`message` field, and `POST /orders` with `{ orderId, sku, quantity }`.

The default project needs no Docker daemon, cloud account, or deployment
credentials.

Each service owns `src/services/<name>/service.ts` and its local implementations.
Routes live in `src/routes/`, and configuration support lives in `src/platform/`.
Keep public descriptors and async handlers in ordinary TypeScript. When installation
is skipped, install dependencies and run `bunx --no-install relkit dev --prepare`
before development. Use `relkit migrate layout` to preview a move of an existing
flat application; additions otherwise preserve its detected root.

## Next steps

- [Create and run an API](https://relkit.dev/docs/learn/create-an-app) starts the Orders tutorial.
- [Route file conventions](https://relkit.dev/docs/build/routes/file-conventions) covers this project's main capability.
