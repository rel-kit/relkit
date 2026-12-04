/**
 * The first-party deploy targets, each an implementation of the public `DeployTarget` contract:
 * Railway (Docker image on Bun or Node) and Cloudflare (Workers). Every
 * target passes the shared suite in `@relkit/testing/deploy-target-conformance`.
 */
import { Cause, Effect, Exit } from "effect";
import type { RuntimeName } from "relkit/runtime";
import { cloudflareTarget } from "./deploy-init-cloudflare-target.js";
import { railwayFiles } from "./deploy-init-railway.js";
import { DeployCommandError } from "./deploy-support.js";
import type { DeployTarget, DeployTargetInput } from "./deploy-target.types.js";

export type * from "./deploy-target.types.js";

/** Graph file `relkit check` writes, named in messages. */
const GRAPH_FILE = ".relkit/generated/application.graph.json";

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

/** Cloudflare: `wrangler.jsonc` with bindings derived from the graph and a deploy workflow. */
export const cloudflareDeployTarget: DeployTarget = Object.freeze({
  id: "cloudflare",
  label: "Cloudflare",
  runtimes: Object.freeze(["workers"] as const),
  defaultRuntime: "workers",
  needsGraph: true,
  plan: async ({ root, graph }: DeployTargetInput) => {
    const exit = await Effect.runPromiseExit(
      cloudflareTarget(root, requiredGraph(graph, "cloudflare")),
    );
    if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
    return { files: exit.value.files, nextSteps: exit.value.nextSteps };
  },
});

/** Every platform target `relkit deploy init` accepts, in documentation order. */
export const DEPLOY_TARGETS: readonly DeployTarget[] = Object.freeze([
  railwayDeployTarget,
  cloudflareDeployTarget,
]);

/**
 * Requires the compiled graph for a target that reads it.
 * @param graph - Graph text or undefined.
 * @param target - Target id, for the message.
 * @returns The graph text.
 * @throws DeployCommandError naming `relkit check` when the graph is missing.
 */
function requiredGraph(graph: string | undefined, target: string): string {
  if (graph === undefined)
    throw new DeployCommandError(
      "RELKIT_DEPLOY_USAGE",
      `relkit deploy init ${target} reads the application graph from ${GRAPH_FILE}; run relkit check first.`,
    );
  return graph;
}
