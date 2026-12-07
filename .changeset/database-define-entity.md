---
"relkit": minor
---

`relkit/database` gains `defineEntity`: an entity declares its fields with the builder `t` (`t.id()`, `t.string().unique()`, `t.timestamps()` and more), its relations behind `() =>` with `t.belongsTo` and `t.hasMany`, its table name, `columns: "preserve"` and composite `uniques`. The types `Row`, `Insert`, `Update` and `KeyWhere` are read from it. `relkit` now carries MikroORM 7 (`@mikro-orm/core`, `@mikro-orm/sql`) and `kysely` as dependencies.
