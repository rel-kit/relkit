---
"@relkit/mysql": patch
"relkit": patch
---

On MySQL, `upsert` inside a transaction now returns the row when another transaction stored it after yours began. Before, it returned `null` when the update left that row as it was.
