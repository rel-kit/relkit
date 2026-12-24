---
"relkit": patch
---

An imported service (Labs) that is bound to a database other than the default one now gets that database as `context.database`, in its functions, middleware and channel guards. Before, it got none. Its hooks are your code and get your default database. Two applications in one process, each with an import of the same name, keep their own databases.
