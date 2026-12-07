---
"@relkit/cli": minor
"relkit": minor
"create-relkit": minor
---

Breaking: `relkit deploy` (`init`, `preview`, `up`, `refresh`, `outputs`, `destroy`), the Railway target, `@relkit/aws`, `@relkit/pulumi`, `relkit/deploy` and `@relkit/cli/deploy-targets` are removed. `relkit deploy` is an unknown command that says to run `relkit docker`. `defineApp({ deployment })` is a type error, and `relkit check` reports `"deployment" is not a defineApp key`; the `AppDeploymentConfig` type is gone. `relkit doctor` no longer checks Pulumi or AWS credentials and rejects `--pulumi` and `--no-pulumi`. `relkit add cache` and `relkit add bucket` no longer take `--source aws`. `relkit migrate` reports `@relkit/deploy`, `@relkit/deploy-pulumi` and `@relkit/cloud-aws` as removed instead of rewriting them. The diagnostic codes `RELKIT_DEPLOY_*`, `RELKIT_DEPLOYMENT_PLAN_INVALID`, `RELKIT_DEPLOYMENT_PLAN_VERSION_UNSUPPORTED` and `RELKIT_PULUMI_WORKSPACE_INVALID` are removed from `relkit/diagnostics`. RelKit never touches an existing `railway.json`, Pulumi project or stack: existing stacks keep running under Pulumi itself. Before: `relkit deploy up --stack production`, `defineApp({ deployment: { engine: "pulumi", host: "aws" } })` After: `relkit docker`, then build the image and run it on your host.
