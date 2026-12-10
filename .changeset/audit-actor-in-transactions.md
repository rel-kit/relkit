---
"relkit": patch
---

Fixed: an audited write inside `database.transaction(...)`, nested or not, records the signed-in user as its actor. Before, `relkit_audit_records.actor` was `null` for every write made through the transaction's context, and only writes on the function's own context named the user.
