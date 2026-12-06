/**
 * Verifies graph-selected native dependency checks without evaluating services.
 * A captured test Layer records phase and source provenance; a database service of
 * `relkit/database` selects no package of its own.
 */
import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import { SelectedDependencies, type DependencySelection } from "relkit/provider/dependencies";
import { checkSelectedServiceRequirements } from "../../src/commands/check-service-dependencies.js";

describe("graph-selected native services", () => {
  it("retains source and selects only the Better Auth package", () => {
    const calls: DependencySelection[] = [];
    const checker = Layer.succeed(SelectedDependencies, {
      check: (selection) =>
        Effect.sync(() => {
          calls.push(selection);
          return [];
        }),
    });
    const graph = JSON.stringify({
      nodes: [
        {
          kind: "service",
          source: { file: "src/services/db/service.ts" },
          capability: { kind: "database", entities: [] },
        },
        {
          kind: "service",
          source: { file: "src/services/sqlite/service.ts" },
          capability: { kind: "database", entities: [] },
        },
        {
          kind: "service",
          source: { file: "src/services/auth/service.ts" },
          capability: { kind: "better-auth" },
        },
        { kind: "service", capability: { kind: "generic" } },
      ],
    });
    Effect.runSync(
      checkSelectedServiceRequirements("/consumer", graph).pipe(Effect.provide(checker)),
    );
    expect(
      calls.map((call) => ({
        capabilities: call.capabilities,
        source: call.source,
        phase: call.phase,
      })),
    ).toEqual([
      { capabilities: ["better-auth"], source: "src/services/auth/service.ts", phase: "check" },
    ]);
  });
});
