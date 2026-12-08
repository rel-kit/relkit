---
"relkit": minor
---

Breaking: the span attribute that says why a read went to the primary or a replica is `relkit.database.target_reason`. The old name had `relkit.database.target` as its prefix, which some telemetry backends do not store. Before: `relkit.database.target.reason` After: `relkit.database.target_reason`
