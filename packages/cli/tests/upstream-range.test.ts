/**
 * `relkit check`, `relkit build` and the server at start accept every upstream version in the
 * LangChain adapter's range, warn above the highest tested one and refuse the next major.
 */
import { rmSync } from "node:fs";
import { afterEach, expect, spyOn, test } from "bun:test";
import { Effect, Layer } from "effect";
import { DependencySourceLive, SelectedDependenciesLayer } from "relkit/provider/dependencies";
import { checkRuntimeIntegrations } from "relkit/host";
import { checkSelectedRequirements } from "../src/commands/check-dependencies.js";
import { captureProductionDependencies } from "../src/commands/build-production-dependencies.js";
import {
  lowerBound,
  raise,
  testedThrough,
  upstreamProject,
  versionsBy,
} from "./upstream-range.fixture.js";

const roots: string[] = [];
const services = SelectedDependenciesLayer.pipe(Layer.provideMerge(DependencySourceLive));

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** Runs the check, build and start dependency checks against one installed version set. */
async function phases(versions: Record<string, string>) {
  const project = upstreamProject(versions);
  roots.push(project.root);
  const failure = (error: unknown) => Effect.succeed({ failed: JSON.stringify(error) });
  const check = await Effect.runPromise(
    checkSelectedRequirements(project.root, project.encodedPlan).pipe(
      Effect.map((diagnostics) => ({ diagnostics: diagnostics ?? [] })),
      Effect.catch(failure),
      Effect.provide(services),
    ),
  );
  const build = await Effect.runPromise(
    captureProductionDependencies(
      project.root,
      project.encodedPlan,
      { contractVersion: 1, nodes: [], edges: [] },
      [],
    ).pipe(Effect.catch(failure), Effect.provide(services)),
  );
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const start = await checkRuntimeIntegrations(project.plan, {
      projectRoot: project.root,
      phase: "runtime",
    }).then(
      () => ({ warnings: warn.mock.calls.map((call) => call.join(" ")) }),
      (error: { readonly code?: string }) => ({ failed: `${error.code}: ${error}` }),
    );
    return { check, build, start };
  } finally {
    warn.mockRestore();
  }
}

test.each([
  ["the lower bound", versionsBy(lowerBound)],
  ["the highest tested version", versionsBy(testedThrough)],
])("%s is accepted without a warning", async (_label, versions) => {
  const result = await phases(versions);
  expect(result.check).toEqual({ diagnostics: [] });
  expect(result.build).not.toHaveProperty("failed");
  expect(result.start).toEqual({ warnings: [] });
});

test("an untested version inside the range is accepted with a warning", async () => {
  const versions = versionsBy(testedThrough);
  const tested = versions.langchain!;
  const untested = raise(tested, "minor");
  const result = await phases({ ...versions, langchain: untested });
  expect(result.check).toEqual({
    diagnostics: [
      expect.objectContaining({
        code: "RELKIT_DEPENDENCY_VERSION_UNTESTED",
        severity: "warning",
        message: expect.stringContaining(`langchain ${untested}`),
      }),
    ],
  });
  expect(JSON.stringify(result.check)).toContain(tested);
  expect(result.build).toMatchObject({ langchain: untested });
  expect(result.start).toEqual({
    warnings: [expect.stringContaining("RELKIT_DEPENDENCY_VERSION_UNTESTED")],
  });
  const [line] = (result.start as { warnings: string[] }).warnings;
  expect(line).toContain(`langchain ${untested}`);
  expect(line).toContain(tested);
  expect(line).toContain("next:");
  expect(line).toContain("https://relkit.dev/docs/errors/relkit-dependency-version-untested");
});

test("the next upstream major fails every phase", async () => {
  const versions = versionsBy(lowerBound);
  const result = await phases({ ...versions, langchain: raise(versions.langchain!, "major") });
  for (const phase of [result.check, result.build, result.start])
    expect(JSON.stringify(phase)).toContain("RELKIT_DEPENDENCY_VERSION_UNSUPPORTED");
});
