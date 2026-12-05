---
"relkit": minor
"@relkit/cli": minor
---

Breaking: the writes of one invocation now commit together. Each invocation gets one session per database service of `relkit/database`: the first write opens a transaction, each repository write, bulk method and `database.query` runs in its own savepoint, a returned value commits before the response is sent, and a throw, a declared error or an interruption (timeout, client abort, shutdown) rolls back. A failed commit fails the invocation with `RELKIT_DB_COMMIT_FAILED`; a function called by another joins the caller's transaction in a savepoint of its own; writing to two databases in one invocation logs `RELKIT_DB_CROSS_DATABASE`. Before: `await database.users.insert({ data }) // committed at once` After: `await database.users.insert({ data }) // committed when the handler returns`
