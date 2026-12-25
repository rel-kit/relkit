---
"@relkit/client": patch
---

`useInfiniteRoute` now keeps the pages of each input apart. Before, two filters of one route shared one cache entry, so the second filter showed the rows of the first. The input of the first page is now the last element of the query key. `relkitKey(scope, "query", name)` still matches every filter in `invalidateQueries`, but `getQueryData`, `setQueryData` and `prefetchInfiniteQuery` need the whole key: `[...relkitKey(scope, "query", name), firstPageInput]`. Entries that an application persisted under the old key are not found.

The input of the first page must now be the same between renders, as the input of `useRoute` is: one that differs each time, such as `{ before: new Date() }`, requests without end. A changed input fetches at once and shows as loading unless `placeholderData` is set.
