---
"relkit": patch
---

Fixed: the memory of a server that uses a database no longer grows with every request. The `RELKIT_DB_REPEATED_STATEMENT` warning now counts statements per request in a raw route, in place of adding up every request since the start.
