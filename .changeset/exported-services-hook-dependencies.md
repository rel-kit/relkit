---
"relkit": minor
---

Labs: an `importService` hook handler's second argument is typed from that hook's own `dependencies`, so `relkit.functions.orders.checkoutCustomer(...)` type-checks. `relkit/services` exports `ImportHookDependencies`, and `ImportOptions` takes it as a fifth type parameter.
