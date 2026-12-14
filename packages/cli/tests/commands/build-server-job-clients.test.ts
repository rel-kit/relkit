/**
 * The generated server gives handlers `context.jobs.<name>`: its client sources are keyed by the
 * job's authored id, as a dependency names it, and not by the graph node id ("job.<id>").
 */
import { expect, test } from "bun:test";
import { SERVER_RUNTIME_SOURCE } from "../../src/commands/build-server-runtime.js";

const descriptor = { id: "reports.build-job" };
const runtime = { name: "default" };

/** Evaluates the generated source with one task-backed job and returns the jobs client sources. */
function jobSources(submitted: unknown[]) {
  const scope = {
    plan: {
      agents: [],
      buckets: [],
      caches: [],
      jobs: [{ id: "job.reports.build-job", jobId: "reports.build-job", profile: "default" }],
    },
    runtimeManifest: { jobs: { "reports.build-job": descriptor } },
    nativeJobsRuntimes: new Map([["default", runtime]]),
    submitJob: (...args: unknown[]) => submitted.push(args),
    // Defined by the email and PDF sources the generated server appends after the runtime source.
    emailSources: () => ({}),
    pdfSources: () => ({}),
  };
  const evaluate = new Function(
    ...Object.keys(scope),
    `${SERVER_RUNTIME_SOURCE.replaceAll("import.meta.url", "undefined")}; return createDependencySources(undefined).jobs;`,
  );
  return evaluate(...Object.values(scope)) as Record<string, { trigger: (input: unknown) => void }>;
}

test("a declared job's client submits the job on the runtime of its service", () => {
  const submitted: unknown[] = [];
  const sources = jobSources(submitted);
  expect(Object.keys(sources)).toEqual(["reports.build-job"]);
  sources["reports.build-job"]?.trigger({ name: "daily" });
  expect(submitted).toEqual([[descriptor, { name: "daily" }, undefined, runtime]]);
});
