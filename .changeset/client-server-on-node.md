---
"@relkit/client": patch
---

`@relkit/client/server` and `@relkit/client/server/tanstack-query` can be imported on Node. Both exported only a `bun` condition, so Node failed with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
