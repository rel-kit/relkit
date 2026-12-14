---
"relkit": minor
"@relkit/cli": minor
---

The handle nests caches, buckets, channels and agents by service and name: `relkit.cache.orders.prices`, and `relkit.agents.orders.orderSupport` for the stored ID `orders.order-support`. The key by stored ID still works, is typed `@deprecated`, and `relkit check` reports it as `RELKIT_DEPRECATED_HANDLE_KEYS`. Rule `handle-paths` rewrites each read. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#handle-paths)
