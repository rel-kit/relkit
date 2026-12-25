---
"@relkit/cli": patch
---

`relkit add notification --provider` tells you to set `appUrl` on the new entry when a notification's `url` is a path. Without it the push has no link.
