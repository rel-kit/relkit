---
"relkit": minor
---

Breaking: the audit trail's table is `relkit_audit_records`, so it cannot meet a table of the application. Run `relkit db migrate create` after the upgrade and read the generated migration before you apply it: it creates the new table, and it does not move the rows of `audit_records`. Before: `select * from audit_records` After: `select * from relkit_audit_records`
