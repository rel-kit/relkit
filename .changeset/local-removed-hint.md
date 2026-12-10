---
"@relkit/cli": patch
---

Fixed: when an import of `@relkit/local` fails, `relkit check` and `relkit migrate` say where channels and agent state go, `cache: { default: redis() }` from `@relkit/redis`, as well as jobs and events. Before, they named only Postgres, and an application with channels learned it needed Redis when `relkit dev` failed.
