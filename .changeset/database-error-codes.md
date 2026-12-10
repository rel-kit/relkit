---
"relkit": minor
---

Breaking: a failure of the database reaches application code as a `DatabaseError` with a `RELKIT_DB_*` code, in place of the ORM's own error class. The new codes are `RELKIT_DB_UNIQUE_VIOLATION`, `RELKIT_DB_FOREIGN_KEY_VIOLATION`, `RELKIT_DB_NOT_NULL_VIOLATION`, `RELKIT_DB_CHECK_VIOLATION`, `RELKIT_DB_LOCK_CONFLICT`, `RELKIT_DB_CONNECTION_FAILED` and `RELKIT_DB_STATEMENT_FAILED`. The message names the entity and the method; the driver's message is on `error.cause`, a plain `Error`. `database.query` returns plain objects on every driver. Before: `catch (error) { if (error.name === "UniqueConstraintViolationException") return taken(); throw error; }` After: `catch (error) { if (error instanceof DatabaseError && error.code === "RELKIT_DB_UNIQUE_VIOLATION") return taken(); throw error; }`
