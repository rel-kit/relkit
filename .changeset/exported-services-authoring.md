---
"relkit": minor
"@relkit/cli": minor
---

Labs: a service can be prepared for other applications. `exportService(service, { props, hooks, database, dev })` in `src/services/<name>/export.ts` declares what an importer supplies, `exportService.hook` declares a hook, `dependencies: { hooks: [...] }` lists it and `context.hooks.<service>.<name>` calls it, and `context.props` reads the props of an exported service. `relkit check` reports the new `RELKIT_SERVICE_EXPORT_*` rules: the shape of `export.ts`, environment reads, hooks, cross-service dependencies, imports from outside the service, raw SQL and missing development values.
