---
"relkit": minor
---

Breaking: a filter of `defineEntity` is turned on with `enabled: true` in place of `default: true`. A filter with an option other than `where` and `enabled` is refused when the entity is defined, so a misspelled option cannot leave a filter off. Before: `filters: { live: { where: { archived: false }, default: true } }` After: `filters: { live: { where: { archived: false }, enabled: true } }`
