---
"relkit": minor
---

Breaking: filter params are typed. `database.withFilters` and the `filters` of `findOne`, `findMany`, `count` and `findNearest` accept only the filter names the entities declare, and only the params of each filter's `where` callback, so annotate that callback's parameter. A read's `filters` takes the filters of its own entity; set a related entity's filter with `database.withFilters`. `FilterParams` is now `FilterParams<Entity>`. Before: `database.withFilters({ tenant: { organisationId } })` compiled and failed at run time when the filter reads `organizationId`. After: `database.withFilters({ tenant: { organizationId } })`
