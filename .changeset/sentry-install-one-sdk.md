---
"@relkit/sentry": patch
---

Changed: the README install command adds `@sentry/bun` only. The exporter loads `@sentry/bun` on Bun and `@sentry/node` on Node, so an app needs only the SDK for its runtime.
