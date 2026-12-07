---
"relkit": patch
"@relkit/cli": patch
---

`relkit db migrate create --initial` adopts a database whose tables already exist: with an empty migration folder it writes the first migration and records it as applied; when the folder already holds the first migration, as a repository sample does, it records that one as applied and writes nothing. A database created by the old Drizzle migrations then runs nothing twice, keeps its rows and its Drizzle log, and `status --check` passes.
