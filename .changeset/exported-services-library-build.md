---
"relkit": minor
"@relkit/cli": minor
"create-relkit": minor
---

Labs: `relkit build` in a package with a `src/services/<name>/export.ts` builds a library in `dist/` with declarations, and leaves out `relkit.config.ts`, `src/routes`, services with no `export.ts`, tests and the `dev` values of `exportService`. It writes each export's contract into the built `export.js` and into `.relkit/generated/contract.json`, prints a summary of what each export needs and offers, and fails with `RELKIT_SERVICE_EXPORT_PEER` when `relkit` is not in `peerDependencies`. The built declaration types each export as `ExportedService<Contract>`, and `RequirementsOf<typeof exported>` from `relkit/services` reads its requirements, props and hooks. `create-relkit <dir> --export` creates a package with an exported service, and `relkit add service <name> --export` adds one. An application with no `export.ts` builds as before. `relkit/schema` exports the `ObjectInput` and `ObjectOutput` types, so a package's declarations can name them. `RELKIT_HANDLE_UNDECLARED` also checks owned middleware. [Build a service package](https://relkit.dev/docs/build/services/export-build)
