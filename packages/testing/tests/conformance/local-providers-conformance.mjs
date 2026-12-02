// Conformance of the local events, jobs, cache and bucket providers for one runtime: CI runs it
// with `bun` on the Bun leg and with `node` on each Node leg of `runtime-features`. Plain JavaScript
// importing the built packages, so each runtime loads the providers as an application does. A case
// is skipped only where a directory or the process has nothing for it: no backend to break and no
// signed URLs.
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createLocalBucketProvider,
  createLocalCacheProvider,
  createLocalEventProvider,
  createLocalJobProvider,
} from "relkit/providers-local";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createBucketsConformanceHarness } from "@relkit/testing/buckets-conformance";
import { createCacheConformanceHarness } from "@relkit/testing/cache-conformance";
import { createEventsConformanceHarness } from "@relkit/testing/events-conformance";
import { createJobsProviderConformanceHarness } from "@relkit/testing/jobs-conformance";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const root = await mkdtemp(join(tmpdir(), "relkit-local-providers-conformance-"));

/**
 * Runs one suite and fails on a case that did not pass, apart from the listed skips.
 * @param harness - Conformance harness. @param skipped - Case ids the provider has nothing for.
 */
async function check(harness, skipped) {
  const report = await runConformance(harness);
  console.log(
    `${report.suite}: ${report.results.map((result) => `${result.id}=${result.outcome}`).join(" ")}`,
  );
  assertConformance(report);
  const actual = report.results.filter((result) => result.outcome === "skip");
  assert.deepEqual(
    actual.map((result) => result.id),
    skipped,
  );
}

try {
  await check(
    createEventsConformanceHarness({
      create: async (namespace, event) => {
        const provider = await createLocalEventProvider(join(root, "events", namespace));
        await provider.registerContract({
          kind: "event",
          id: event.id,
          version: event.version,
          input: { type: "object" },
          source: { file: "conformance.ts", line: 1, column: 1 },
        });
        return provider;
      },
    }),
    ["backend-failure"],
  );
  let instances = 0;
  await check(
    createJobsProviderConformanceHarness({
      create: () => createLocalJobProvider(join(root, "jobs", String(instances++)), "conformance"),
    }),
    ["unknown-acknowledgement"],
  );
  await check(
    createCacheConformanceHarness({ create: (cacheId) => createLocalCacheProvider({ cacheId }) }),
    ["backend-failure"],
  );
  await check(
    createBucketsConformanceHarness({
      create: () => createLocalBucketProvider({ root: join(root, "bucket") }),
      limited: (_prefix, policy) =>
        createLocalBucketProvider({ root: join(root, "limited-bucket"), ...policy }),
    }),
    ["signed-urls", "backend-failure", "signed-upload-limits"],
  );
  console.log(`Local providers conformance passed on ${runtime}`);
} finally {
  await rm(root, { recursive: true, force: true });
}
