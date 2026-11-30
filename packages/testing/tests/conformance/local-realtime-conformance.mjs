// Local realtime conformance for one runtime: CI runs it with `bun` on the Bun leg and with `node`
// on each Node leg of `runtime-features`. Plain JavaScript importing the built packages, so each
// runtime loads the provider as an application does. The local provider runs the published
// realtime suite of `@relkit/testing`, the same cases the Redis provider runs; the only case it
// skips is `backend-failure`, because a directory on disk has no backend to break.
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalRealtimeProvider } from "relkit/providers-local";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createRealtimeConformanceHarness } from "@relkit/testing/realtime-conformance";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const root = await mkdtemp(join(tmpdir(), "relkit-local-realtime-conformance-"));

try {
  const report = await runConformance(
    createRealtimeConformanceHarness({
      create: (profile) => createLocalRealtimeProvider(join(root, profile), { pollingMs: 50 }),
    }),
  );
  assertConformance(report);
  const skipped = report.results.filter((result) => result.outcome === "skip");
  assert.deepEqual(
    skipped.map((result) => result.id),
    ["backend-failure"],
    "only backend-failure may be skipped",
  );
  const outcomes = report.results.map((result) => `${result.id}=${result.outcome}`);
  console.log(`${report.suite}: ${outcomes.join(" ")}`);
  console.log(`Local realtime conformance passed on ${runtime}`);
} finally {
  await rm(root, { recursive: true, force: true });
}
