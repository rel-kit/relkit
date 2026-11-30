/**
 * Upstream packages require each other: `langchain` 1.6 depends on `langsmith >=0.11.0 <1.0.0`,
 * so the adapter's `langsmith` range has to accept the version `langchain` installs.
 */
import { rmSync } from "node:fs";
import { expect, test } from "bun:test";
import { Effect } from "effect";
import { checkSelectedRequirements } from "../src/commands/check-dependencies.js";
import {
  capabilities,
  upstreamProject,
  versionsBy,
  testedThrough,
} from "./upstream-range.fixture.js";

// What npm lists for langchain@1.6.8 (2026-11-29); its lowest langsmith is the one tested here.
const langchain = { version: "1.6.8", dependencies: { langsmith: ">=0.11.0 <1.0.0" } };

test("an application on langchain 1.6 with the langsmith it requires passes the dependency check", async () => {
  const project = upstreamProject(
    { ...versionsBy(testedThrough), langchain: langchain.version, langsmith: "0.11.0" },
    { langchain: { dependencies: langchain.dependencies } },
  );
  try {
    const result = await Effect.runPromise(
      checkSelectedRequirements(project.root, project.encodedPlan).pipe(
        Effect.map(() => "accepted"),
        Effect.catch((error) => Effect.succeed(JSON.stringify(error))),
        Effect.provide(capabilities),
      ),
    );
    expect(result).toBe("accepted");
  } finally {
    rmSync(project.root, { recursive: true, force: true });
  }
});
