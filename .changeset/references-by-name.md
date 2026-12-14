---
"relkit": minor
"@relkit/cli": minor
"@relkit/langchain": minor
---

References take names: a job's `task: "orders.exportOrders"`, a tool's `target: "orders.getOrder"`, an agent's `tools: ["orders.lookupOrder"]`, a rate limit's `store: "orders.rateLimits"`, `http.transform("orders.normalizeId", source)`, `errors: ["orders.notFound"]` and an event function's `event: "orders.orderCreated"`. A handler raises a listed error with `context.fail("orders.notFound", { orderId })`. Imported descriptors and `asTool()` still work and warn `RELKIT_DEPRECATED_REFERENCE_IMPORTS`, `new X(...)` and `fail()` warn `RELKIT_DEPRECATED_ERROR_INSTANCES`, and an event's stored ID spelled apart from its name warns `RELKIT_DEPRECATED_EVENT_ID`; `relkit migrate` rewrites the first two with rules `references-by-name` and `context-fail`. `relkit rename` also renames route targets, these references, `context.fail` names and the `dependencies` of middleware, raw routes and channels, and takes the kind `transform`. The LangChain adapter accepts named tools. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#references-by-name), [context.fail](https://relkit.dev/guides/upgrade/relkit-1-3#context-fail)
