/**
 * Runs paired compiler acceptance in a native Bun process so the existing fixture
 * evaluator retains its runtime and module provenance. Signal-driven interruption
 * settles temporary fixture cleanup before the probe exits.
 */
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { Effect } from "effect";
import { diffGraph, validateGraphShape, type ApplicationGraph } from "relkit/graph";
import { compileProject } from "../../../../tests/compiler/fixture-runner.js";
import { compileGroupedFixtureEffect } from "./grouped-fixture.js";
import { layoutContract } from "../../src/compiler/layout-contract.js";
import { runLayoutProbe } from "./layout-probe-runner.js";
import { assertGroupedArtifacts } from "./grouped-artifacts.js";
import { assertGroupedSourceNavigation } from "../../../../tests/inspector/grouped-source-navigation.js";
import type { NormalizedGraph } from "../../src/compiler/normalize-graph-types.js";

/**
 * Admits the compiler's graph projection only after the native graph validator proves its contract.
 * @param graph - Actual canonical compiler result.
 * @returns The native SDK graph, preserving every node, edge and object identity.
 */
function nativeGraph(graph: NormalizedGraph): ApplicationGraph {
  validateGraphShape(graph);
  // Compiler and graph SDK expose different static projections of the same validated native contract.
  return graph as ApplicationGraph;
}

/**
 * Checks that the native graph diff of a source-only move reports only moved sources.
 * @param before - Flat canonical compiler graph.
 * @param after - Grouped canonical compiler graph.
 */
function assertGroupedGraphDiff(before: NormalizedGraph, after: NormalizedGraph): void {
  const diff = diffGraph(nativeGraph(before), nativeGraph(after));
  assert.equal(diff.hasBreakingChanges, false);
  assert.ok(diff.changes.some((change) => change.change === "source-moved"));
  assert.ok(diff.changes.every((change) => change.change === "source-moved"));
}

/**
 * Verifies one real fixture before and after a complete service source move.
 * @param name - Checked-in fixture directory, supplied by the owning test process.
 * @returns Lazy acceptance assertions; operational failures and defects remain visible.
 */
const acceptance = Effect.fn("LayoutProbe.acceptance")(function* (name: string) {
  const root = resolve(import.meta.dir, "../../../../tests/compiler/fixtures", name);
  const flat = yield* Effect.tryPromise(() => compileProject(name, root));
  const grouped = yield* compileGroupedFixtureEffect(`${name}-grouped`, root, flat.sources);
  assert.equal(flat.exitCode, 0);
  assert.deepEqual(
    grouped.diagnostics.filter((diagnostic) => diagnostic.severity === "error"),
    [],
  );
  const before = flat.normalization.graph;
  const after = grouped.normalization.graph;
  assert.ok(before);
  assert.ok(after);
  assert.deepEqual(layoutContract(after), layoutContract(before));
  assertGroupedArtifacts(flat, grouped);
  assertGroupedSourceNavigation(before, after);
  assertGroupedGraphDiff(before, after);
  assert.ok(after.nodes.some((node) => node.source.file.startsWith("src/services/")));
  assert.equal(
    after.nodes.some((node) => node.id.startsWith("services.")),
    false,
  );
  const identities = new Set(
    flat.normalization.descriptors.map((descriptor) => `${descriptor.kind}:${descriptor.id}`),
  );
  assert.deepEqual(
    new Set(
      grouped.normalization.descriptors.map((descriptor) => `${descriptor.kind}:${descriptor.id}`),
    ),
    identities,
  );
});

if (import.meta.main) await runLayoutProbe(acceptance(process.argv[2] ?? "valid-minimal"));
