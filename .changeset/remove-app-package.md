---
"relkit": minor
"@relkit/cli": minor
---

Breaking: the package `@relkit/app`, deprecated since 0.9.0 with `RELKIT_DEPRECATED_APP_PACKAGE`, is removed: no `@relkit/app` is published at 1.0.0, and the last release, 0.13.1, does not work with RelKit 1.0. Import `relkit` and its subpaths; `relkit migrate` rewrites the imports and drops the dependency. Before: `import { defineFunction } from "@relkit/app/functions";` After: `import { defineFunction } from "relkit/functions";`
