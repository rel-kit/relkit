---
"relkit": minor
---

Breaking: `relkit/schema` no longer exports `z`, the alias of the built-in schema builder deprecated since 0.9.0. Import `s`; `relkit migrate` rewrites the import and every use. Before: `import { z } from "relkit/schema"; const input = z.object({ id: z.string() });` After: `import { s } from "relkit/schema"; const input = s.object({ id: s.string() });`
