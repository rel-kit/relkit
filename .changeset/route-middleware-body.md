---
"relkit": patch
---

A route middleware that reads the request body through `context.req`, such as `context.req.text()` in a webhook signature check, now leaves the same bytes for the route. The route answered 500 before. A body read from `context.req.raw` cannot be given back, so read it through `context.req`.
