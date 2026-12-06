---
"relkit": minor
---

Migrations on a `mysql()` entry run under the named lock `get_lock('relkit.migrations')`, so two `relkit db migrate up` runs started together apply each migration once.
