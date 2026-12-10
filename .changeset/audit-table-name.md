---
"relkit": minor
---

Breaking: the audit trail's table is `relkit_audit_records`, so it cannot meet a table of the application. Run `relkit db migrate create` after the upgrade and read the generated migration before you apply it: it creates `relkit_audit_records` and drops `audit_records` with its rows. To keep the rows, replace those two statements with `alter table audit_records rename to relkit_audit_records` and `alter table relkit_audit_records add column key json null` (`jsonb` on Postgres). Before: `select * from audit_records` After: `select * from relkit_audit_records`
