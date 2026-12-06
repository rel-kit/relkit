---
"relkit": patch
---

A failed database call, including an explicit `transaction` rolled back by a throw, now ends its `relkit.database.<op>` span with an error status in OTLP and the Inspector, with the bounded `database.<op> failed` message; `relkit.database.outcome` stays `rollback`. The invocation's own transaction keeps an ok status when it rolls back after a failed handler, whose failure is on the function span; a failed commit is still an error.
