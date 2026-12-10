---
"@relkit/cli": patch
---

Fixed: `relkit db migrate` without a subcommand, or with an unknown one, fails with `RELKIT_DB_CONFIG` and exit 2: "Expected relkit db migrate create | up | down | status." Before, it reported `RELKIT_DB_MIGRATE_FAILED`, "Migration worker failed", which hid the usage mistake.
