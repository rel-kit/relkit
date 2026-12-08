---
"@relkit/mongodb": minor
---

Breaking: `Migration` of `@relkit/mongodb/migrations` is a class RelKit declares, in place of a subclass of MikroORM's. Generated migration files run unchanged: the class has `name`, `up`, `down`, `isTransactional`, `getDb`, `getCollection`, `createSearchIndex` and `dropSearchIndex`. `getCollection` takes a collection name only, and these members of MikroORM's class are no longer there: `reset`, `setTransactionContext` and the protected `driver`, `config` and `ctx`. Before: `this.getCollection(Article)` After: `this.getCollection("articles")`
