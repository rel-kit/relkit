---
"relkit": minor
---

`findMany` takes `page` and `perPage` in place of `limit` and `offset`, and then returns a page: `rows`, `total`, `page`, `perPage`, `lastPage` and `nextPage`. `perPage` is 20 by default and at most 100 (`RELKIT_DB_PAGE`); `page` with `limit`, and `perPage` without `page`, are type errors; an optional `page` is typed as a page or rows. The types `Page` and `Pagination` are exported from `relkit/database`.
