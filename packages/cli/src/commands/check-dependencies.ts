/**
 * Performs declaration-only integration discovery before avoidable evaluation,
 * then validates graph-selected SDK requirements before publishing preparation.
 * Resolver authority remains a captured provider service and never installs code.
 */
import { Effect, Schema } from "effect";
import { prefilterSources } from "../compiler/index.js";
import { IntegrationDependencyRequirements } from "relkit/contracts";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import {
  dependencyWarningMessage,
  SelectedDependencies,
  type CheckedPackageIdentity,
} from "relkit/provider/dependencies";
import { CliCompiler } from "../services/compiler.service.js";
import { cliAdapterError, cliTry } from "../cli-errors.js";
import type { CheckSource } from "./check.types.js";
import { checkSourceServiceRequirements } from "./check-service-dependencies.js";
import { resolve } from "node:path";

const Plan = Schema.Struct({
  integrations: Schema.Array(
    Schema.Struct({
      packageName: Schema.String,
      capability: Schema.String,
      requirements: Schema.optional(IntegrationDependencyRequirements),
    }),
  ),
});

/**
 * Resolves literal RelKit imports using existing AST facts without evaluation.
 * @param projectRoot - Actual consuming application root.
 * @param sources - Unevaluated source snapshots already owned by the caller.
 * @param configurationPath - Exact selected config remains strict even under excluded source paths.
 * @param exclude - Accepted compiler exclusions for ordinary application sources.
 * @returns Lazy validated integration metadata or original compiler I/O failure.
 */
export const preflightSourceImports = Effect.fn("Project.preflightImports")(function* (
  projectRoot: string,
  sources: readonly CheckSource[],
  configurationPath = "relkit.config.ts",
  exclude?: readonly string[],
) {
  const compiler = yield* CliCompiler;
  const candidates = yield* cliTry("project.dependencyImports", () =>
    sourceIntegrationCandidates(projectRoot, sources, configurationPath, exclude),
  );
  yield* checkSourceServiceRequirements(projectRoot, candidates);
  const packages = yield* compiler.integrationPackages(
    sourceIntegrationImports(projectRoot, candidates, configurationPath),
  );
  const checker = yield* SelectedDependencies;
  yield* Effect.forEach(
    packages,
    (entry) => {
      // Intrinsically native agent declarations require execution peers, while
      // multi-capability metadata never activates an unrelated optional peer.
      const capabilities =
        entry.integrationId === "langchain"
          ? ["agent-execution"]
          : entry.registrations.length === 1
            ? entry.registrations.map((item) => item.capability)
            : [];
      const source = candidates.find((candidate) =>
        candidate.imports.some(
          (name) => name === entry.packageName || name.startsWith(`${entry.packageName}/`),
        ),
      )?.fileName;
      return checker.check({
        projectRoot,
        adapter: entry.packageName,
        capabilities,
        phase: "check",
        requirements: entry.requirements ?? [],
        ...(source === undefined ? {} : { source }),
      });
    },
    { concurrency: 1, discard: true },
  ).pipe(Effect.mapError((cause) => cliAdapterError("project.dependencyImports", cause)));
  return packages;
});

/**
 * Separates strict configuration definitions from ordinary source helper imports. An agent's adapter
 * package is imported by the file that selects it, so it is found here; `required` adds the adapter
 * packages the evaluated agents name that no source imports.
 */
export function sourceIntegrationImports(
  projectRoot: string,
  candidates: ReturnType<typeof prefilterSources>["candidates"],
  configurationPath = "relkit.config.ts",
  required: readonly string[] = [],
) {
  const config = resolve(projectRoot, configurationPath);
  const imports = candidates
    .filter((candidate) => resolve(projectRoot, candidate.fileName) === config)
    .flatMap((candidate) => candidate.imports);
  const applicationImports = candidates
    .filter((candidate) => resolve(projectRoot, candidate.fileName) !== config)
    .flatMap((candidate) => candidate.imports);
  for (const name of required)
    if (![...imports, ...applicationImports].includes(name)) imports.push(name);
  return { projectRoot, imports, applicationImports };
}

/**
 * Lists the adapter package of each agent: `@relkit/<integrationId>` of its `runtime`, and
 * `@relkit/langchain` for a graph workflow, which names no adapter and runs on LangChain.
 * @param descriptors - Evaluated application descriptors; an agent's `runtime` is in its metadata.
 * @returns Sorted, distinct package names; empty without agents.
 */
export function agentAdapterPackages(
  descriptors: readonly { readonly kind: string; readonly metadata?: unknown }[],
): string[] {
  const packages = new Set<string>();
  for (const descriptor of descriptors) {
    if (descriptor.kind !== "agent") continue;
    const metadata = descriptor.metadata as { readonly runtime?: unknown } | undefined;
    const runtime = metadata?.runtime as { readonly integrationId?: unknown } | undefined;
    const integrationId =
      typeof runtime?.integrationId === "string" ? runtime.integrationId : "langchain";
    packages.add(`@relkit/${integrationId}`);
  }
  return [...packages].sort();
}

/** Keeps the selected configuration in preflight while retaining ordinary application exclusions. */
export function sourceIntegrationCandidates(
  projectRoot: string,
  sources: readonly CheckSource[],
  configurationPath = "relkit.config.ts",
  exclude?: readonly string[],
) {
  const config = resolve(projectRoot, configurationPath);
  const configuration = sources.filter(
    (source) => resolve(projectRoot, source.fileName) === config,
  );
  const application = sources.filter((source) => resolve(projectRoot, source.fileName) !== config);
  return [
    ...prefilterSources(configuration, { projectRoot, exclude: [] }).candidates,
    ...prefilterSources(application, { projectRoot, ...(exclude === undefined ? {} : { exclude }) })
      .candidates,
  ];
}

/**
 * Revalidates selected check-phase SDKs before generated artifacts become valid.
 * @param projectRoot - Consumer boundary used for adapter resolution.
 * @param encodedPlan - Generated accepted plan JSON; an empty failed plan is skipped.
 * @returns Lazy warnings for accepted versions newer than the tested ones; original typed
 *   dependency failures are retained as CLI causes.
 */
export const checkSelectedRequirements = Effect.fn("Project.selectedDependencies")(function* (
  projectRoot: string,
  encodedPlan: string,
) {
  if (encodedPlan === "") return [];
  const plan = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Plan))(encodedPlan).pipe(
    Effect.mapError((cause) => cliAdapterError("project.dependencyPlan", cause)),
  );
  if (!plan.integrations.some((entry) => (entry.requirements?.length ?? 0) > 0)) return [];
  const checker = yield* SelectedDependencies;
  const checked = yield* Effect.forEach(
    plan.integrations,
    (entry) =>
      checker.check({
        projectRoot,
        adapter: entry.packageName,
        capabilities: [entry.capability],
        phase: "check",
        requirements: entry.requirements ?? [],
      }),
    { concurrency: 1 },
  ).pipe(Effect.mapError((cause) => cliAdapterError("project.selectedDependencies", cause)));
  return untestedDiagnostics(checked.flat());
});

/**
 * Turns accepted but untested upstream versions into one warning per package.
 * @param checked - Identities the dependency check accepted.
 * @returns Warning diagnostics; they never fail the check.
 */
export function untestedDiagnostics(checked: readonly CheckedPackageIdentity[]): Diagnostic[] {
  const byPackage = new Map(
    checked.flatMap((identity) =>
      identity.warning === undefined ? [] : [[identity.name, identity.warning] as const],
    ),
  );
  return [...byPackage.values()].map((warning) =>
    createDiagnostic({
      code: warning.code,
      severity: "warning",
      message: dependencyWarningMessage(warning),
      suggestion: `Run your tests with this version, or install the tested one with \`${warning.install}\`.`,
    }),
  );
}
