---
"relkit": minor
"@relkit/cli": minor
---

A route file exports one map, `export const routes = defineRoutes({ GET: "orders.getOrder", POST: { target: "orders.createOrder", successStatus: 201 } })`, from `relkit/routes` (`defineRoutesEffect` from `relkit/effect`): each method names a public function or takes a raw `handler`. Middleware (`defineMiddleware(path, { dependencies, handler })`), raw route entries and channel guards (`defineChannel({ dependencies, client: { authorize } })`) list what they call in `dependencies` and get clients that call as `system`; a channel guard runs before every frame, so its calls do too. `getRelkit()` still works there, and `relkit check` reports it inside an inline middleware or raw handler as `RELKIT_HANDLE_UNDECLARED` at the level of `check.handleOutsideStartup`, off by default. `defineRoute` exports and `defineServiceRoutes` still work and warn `RELKIT_DEPRECATED_ROUTE_EXPORTS`; `relkit migrate` rewrites them and keeps every route ID. One `relkit migrate --write` run now runs the rules again over their own result until nothing changes. Rule `route-map`. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#route-map)
