/**
 * Postgres runtime conformance for one runtime: CI runs it with `bun` on the Bun leg and with
 * `node --experimental-strip-types` on each Node leg, against the job's Postgres service
 * (`RELKIT_TEST_POSTGRES_URL`) or a container (`RELKIT_TEST_DOCKER=1`). It imports the built
 * package, so the runtime loads the client the backend ships with, and runs the published jobs and
 * events suites of `@relkit/testing` plus the check that two instances enqueue one run per
 * schedule occurrence. The fault-injection suites stay on Bun in `bun run test:postgres`.
 */
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { createPostgresEventProvider, createPostgresJobsRuntime } from "@relkit/postgres/runtime";
import type { PostgresEventProvider, PostgresJobsRuntime } from "@relkit/postgres/runtime";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createEventsConformanceHarness } from "@relkit/testing/events-conformance";
import { createJobsProviderConformanceHarness } from "@relkit/testing/jobs-conformance";
import { contextFor } from "../jobs-fixtures.ts";
import { acquirePostgres } from "../postgres-harness.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const postgres = await acquirePostgres();
assert.ok(postgres, "Set RELKIT_TEST_POSTGRES_URL or RELKIT_TEST_DOCKER=1");
const url = postgres.url;
const suffix = randomUUID().slice(0, 8);

try {
  const jobs = await runConformance(
    createJobsProviderConformanceHarness({
      create: () => createPostgresJobsRuntime({ url, service: `jobs-${suffix}` }),
      faulty: () =>
        createPostgresJobsRuntime({
          url,
          service: `jobs-${suffix}`,
          faults: { loseSubmitResponse: true },
        }),
    }),
  );
  report("jobs", jobs);
  assert.equal(jobs.results.length, 6, "the jobs suite has six cases");

  const events = await runConformance(
    createEventsConformanceHarness({
      create: (profile) =>
        createPostgresEventProvider({
          url,
          profile: `${profile}-${suffix}`,
          consumers: false,
          maxConnections: 3,
        }),
      deliver: async (provider) => (provider as PostgresEventProvider).deliverDue(),
      failing: () =>
        createPostgresEventProvider({
          url: "postgres://relkit@127.0.0.1:1/relkit",
          profile: "failing",
          consumers: false,
          maxConnections: 1,
        }),
    }),
  );
  report("events", events);

  await oneRunPerOccurrence(`schedules-${suffix}`);
  console.log(`schedules: one run per occurrence on two instances`);
  console.log(`Postgres conformance passed on ${runtime}`);
} finally {
  await postgres.close();
}

/**
 * Prints a suite's outcomes and fails on any case that did not pass.
 * @param suite - Suite name. @param result - Conformance report.
 */
function report(suite: string, result: Awaited<ReturnType<typeof runConformance>>): void {
  const cases = result.results.map((entry) => `${entry.id}=${entry.outcome}`).join(" ");
  console.log(`${suite}: ${cases}`);
  assertConformance(result);
}

/**
 * Two instances tick one schedule for 1.5 s; every claimed occurrence must have exactly one run.
 * @param service - Jobs service isolating this check.
 */
async function oneRunPerOccurrence(service: string): Promise<void> {
  const instances = ["instance-a", "instance-b"].map((workerId) => instance(service, workerId));
  try {
    const context = contextFor(service);
    const schedule = {
      id: "every-100ms",
      input: { digest: "every-100ms" },
      every: 100,
      metadata: { jobId: "jobs.digest" },
    };
    for (const each of instances) await each.schedules.upsert(schedule, context);
    const [first, second] = instances as [PostgresJobsRuntime, PostgresJobsRuntime];
    const deadline = Date.now() + 1_500;
    while (Date.now() < deadline)
      await Promise.all([first.tickSchedules(), second.tickSchedules(), first.tickSchedules()]);
    const occurrences = await postgres!.query(
      `select occurrence_at from relkit_schedule_occurrences where service = '${service}'`,
    );
    const runs = await postgres!.query(
      `select request->>'occurrenceIdentity' as occurrence, count(*)::int as runs
       from relkit_job_runs where service = '${service}' group by 1`,
    );
    assert.ok(occurrences.length >= 5, `only ${occurrences.length} occurrences were claimed`);
    assert.equal(runs.length, occurrences.length, "every occurrence has a run");
    assert.ok(
      runs.every((row) => row.runs === 1),
      `an occurrence has more than one run: ${JSON.stringify(runs.filter((row) => row.runs !== 1))}`,
    );
  } finally {
    await Promise.all(instances.map((each) => each.close()));
  }
}

/**
 * Starts one scheduler instance that submits but runs no worker.
 * @param service - Jobs service. @param workerId - Instance identity.
 * @returns The jobs runtime.
 */
function instance(service: string, workerId: string): PostgresJobsRuntime {
  const jobs = createPostgresJobsRuntime({ url, service, workerId, maxConnections: 3 });
  jobs.registerWorker({
    definitions: [
      { jobId: "jobs.digest", taskId: "tasks.digest", taskVersion: "1", buildId: "build.test" },
    ],
    executor: { execute: async () => null },
    startWorker: false,
  });
  return jobs;
}
