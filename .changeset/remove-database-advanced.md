---
"relkit": minor
---

Breaking: `relkit/database/advanced` is removed, with `entityManager` and `orm`. No RelKit entry point hands out MikroORM's API, so a MikroORM upgrade ships inside an ordinary RelKit release. Use `queryBuilder` of `relkit/database` for joins, grouping and aggregates, and `database.query` with `sql` for anything else. Before: `const rows = await entityManager(context.database).createQueryBuilder(Order, "o").select(["status", raw("sum(total) as revenue")]).groupBy("status").execute();` After: `const rows = await queryBuilder(context.database, Order).select({ status: "status", revenue: sum("total") }).groupBy("status").all();`
