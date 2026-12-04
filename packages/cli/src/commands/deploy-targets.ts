/**
 * The first-party deploy targets, each an implementation of the public `DeployTarget` contract:
 * Railway (Docker image on Bun or Node). Every target passes the shared suite in
 * `@relkit/testing/deploy-target-conformance`.
 */
import type { RuntimeName } from "relkit/runtime";
import { railwayFiles } from "./deploy-init-railway.js";
import type { DeployTarget, DeployTargetInput } from "./deploy-target.types.js";

export type * from "./deploy-target.types.js";

/** Railway: a source Dockerfile, `railway.json` and a deploy workflow. */
export const railwayDeployTarget: DeployTarget = Object.freeze({
  id: "railway",
  label: "Railway",
  runtimes: Object.freeze(["bun", "node"] as const),
  defaultRuntime: "bun",
  needsGraph: false,
  plan: async ({ runtime }: DeployTargetInput) => ({
    files: railwayFiles(runtime as RuntimeName),
    nextSteps: [
      "Create a Railway project with a Postgres database and an empty service (railway init, railway add --database postgres, railway add --service web).",
      "Set DATABASE_URL=${{Postgres.DATABASE_URL}} on the service, generate a domain, then run railway up --service web.",
      "For CI, add the RAILWAY_TOKEN secret and the RAILWAY_SERVICE variable in GitHub; the workflow deploys every push to main.",
    ],
  }),
});

/** Every platform target `relkit deploy init` accepts, in documentation order. */
export const DEPLOY_TARGETS: readonly DeployTarget[] = Object.freeze([railwayDeployTarget]);
