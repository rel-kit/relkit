---
"create-relkit": minor
"@relkit/cli": minor
---

Breaking: `create --cloud` and `create --deploy` are removed from `create-relkit` and `relkit create`; passing either is an unknown-option usage error. Creation no longer adds `@relkit/aws`, `@relkit/pulumi`, a `deployment` key or `deploy` scripts, and the creation result, `CreateOptions` and the capability table drop their `cloud` and `deploy` fields (`CREATE_CLOUDS`, `CREATE_DEPLOYMENTS`, `CreateCloud`, `CreateDeployment` and `TemplateManifest` are gone). Before: `create-relkit app --cloud aws --deploy pulumi` After: `create-relkit app`, then `relkit docker`.
