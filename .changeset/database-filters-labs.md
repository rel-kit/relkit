---
"relkit": minor
---

Labs: entities declare `filters`, named `where` clauses that apply to every query, page, count and relation load of the entity and to its key and bulk writes. A filter's `where` can take params, such as a tenant: give them with `database.withFilters({ tenant: { organizationId } })` or a read's `filters`, and a filter that is on without its params fails closed with `RELKIT_DB_FILTER_PARAMS`. The guide is at `/docs/modules/database/filters`.
