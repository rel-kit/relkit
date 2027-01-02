---
"@relkit/cli": patch
---

Fixed: the generated event, task and job types use the stored ID, such as `orders.placed`. An event without an `id` had a random key, and one with `id: "placed"` had the key `placed`, which type-checked although no event has that name. You can remove a `declare global` block that adds the right name by hand; one that stays is still valid.
