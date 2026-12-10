---
"@relkit/cli": patch
---

Fixed: other services and routes may import a database service's `entities/<name>.entities.ts`, the name `relkit auth generate` gives `auth.entities.ts`, as they already could `entities/<name>.entity.ts`. Before, `relkit check` rejected such an import with `RELKIT_DOMAIN_BOUNDARY` and pointed at the database service's `service.ts`.
