/** Finalizes selected dependencies and scripts before the scaffold transaction starts, preserving unrelated authored manifest fields. */

import { observeExecution } from "relkit/contracts/operation";
import { Effect } from "effect";
import { domainTry } from "create-relkit/generator-errors";
import { mergeScaffoldManifest, scaffoldManifestDependencies } from "./plan-manifest.js";
import { mergeEngineDependencies } from "./plan-manifest-engines.js";
import { resolveProjectDependenciesEffect } from "./project-catalog.js";
import type { PlanBuilderEffects } from "./plan-builder-effects.js";
import type { PlanBuilderState } from "./plan-builder.types.js";

/**
 * Finishes dependencies and scripts before transaction mutation begins.
 * @param builder - Request owner whose state remains authoritative in its Ref.
 * @param state - Read-only snapshot passed by the private request-state owner.
 * @returns Newly introduced concrete dependencies.
 */
export const finalizeManifestEffect = Effect.fn("PlanBuilder.finalizeManifest")(
  function* (builder: PlanBuilderEffects, state: PlanBuilderState) {
    const source = yield* builder.readEffect("package.json");
    const declared = yield* domainTry(() => scaffoldManifestDependencies(source));
    const requested = Object.fromEntries(
      [...state.dependencies].flatMap((name) =>
        declared[name] === undefined ? [] : [[name, declared[name]]],
      ),
    );
    const resolved = yield* resolveProjectDependenciesEffect(
      builder.discovery.projectRoot,
      requested,
    );
    const result = yield* domainTry(() =>
      state.dependencies.size === 0 && state.scripts.size === 0
        ? { content: source, added: {} }
        : mergeScaffoldManifest(source, state.dependencies, state.scripts, resolved),
    );
    const engines = yield* domainTry(() => mergeEngineDependencies(result.content, state.engines));
    const content = engines.content;
    yield* builder.updateEffect("package.json", () => content);
    return { ...result.added, ...engines.added };
  },
  (effect) => observeExecution("generator", "planning.finalizeManifest", effect),
);
