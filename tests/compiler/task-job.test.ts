/**
 * A task's `job` option (design D12) in the compiler: it configures the implicit job with the name
 * and durable ID that job has without the option, job files that bind a task keep working, and a
 * task whose `job` meets a job file that is its default fails the check naming both sources.
 */
import { describe, expect, test } from "bun:test";
import { createRegistrationPlan } from "relkit/graph";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const taskFile = "src/services/orders/tasks/cleanup.task.ts";
const schema = { $relkit: "schema", jsonSchema: { type: "object" } };
const schedule = { id: "dailyCleanup", cron: "0 0 * * *", timezone: "UTC", input: {} };

function taskExport(job?: Readonly<Record<string, unknown>>) {
  return {
    descriptor: {
      kind: "task",
      id: "orders.cleanup",
      ref: { kind: "task", id: "orders.cleanup" },
      metadata: {
        input: schema,
        output: schema,
        version: "1",
        execution: "retryable",
        ...(job === undefined ? {} : { job }),
      },
    },
    exportName: "cleanupOrders",
    exportKind: "named" as const,
    source: { file: taskFile, line: 1, column: 1 },
    reference: {
      generationId: "test",
      descriptorId: "orders.cleanup",
      kind: "task",
      module: taskFile,
      exportName: "cleanupOrders",
    },
  };
}

function jobExport(name: string, id: string, extra: Readonly<Record<string, unknown>> = {}) {
  const file = `src/services/orders/jobs/${name}.job.ts`;
  return {
    descriptor: {
      kind: "job",
      id,
      ref: { kind: "job", id },
      metadata: {
        name,
        task: {
          kind: "task",
          id: "orders.cleanup",
          ref: { kind: "task", id: "orders.cleanup" },
          version: "1",
          input: schema,
          output: schema,
        },
        ...extra,
      },
    },
    exportName: name,
    exportKind: "named" as const,
    source: { file, line: 1, column: 1 },
    reference: {
      generationId: "test",
      descriptorId: id,
      kind: "job",
      module: file,
      exportName: name,
    },
  };
}

const jobsOf = (result: ReturnType<typeof normalizeCompilation>) =>
  result.descriptors.filter((descriptor) => descriptor.kind === "job");
const errors = (result: ReturnType<typeof normalizeCompilation>) =>
  result.diagnostics.filter((diagnostic) => diagnostic.severity === "error");

describe("a task's job option", () => {
  test("a schedule on the task is the implicit job's, with its name and durable ID", () => {
    const plain = normalizeCompilation({ extracted: [taskExport()] });
    const result = normalizeCompilation({ extracted: [taskExport({ schedules: [schedule] })] });
    expect(errors(result)).toEqual([]);
    const [job] = jobsOf(result);
    const [before] = jobsOf(plain);
    expect(job).toMatchObject({ id: before?.id, exportName: "cleanupOrders" });
    expect(job?.value).toMatchObject({
      name: "cleanupOrders",
      implicit: true,
      private: true,
      schedules: [schedule],
    });
    const manifest = JSON.parse(result.outputs.jobsManifest ?? "{}") as Record<string, any>;
    expect(manifest.nameToId).toEqual({ cleanupOrders: "orders.cleanup" });
    expect(manifest.schedules[0]).toMatchObject({ id: "dailyCleanup" });
    // The server's native worker reconciles each plan job's schedules against its job service,
    // so the schedule submits the implicit job, input included.
    const plan = createRegistrationPlan(result.graph!);
    const planned = (plan.jobs ?? []).find((entry) => entry.jobId === "orders.cleanup");
    expect(planned).toMatchObject({ name: "cleanupOrders", schedules: [schedule] });
  });

  test("a client policy exposes the implicit job and a connection selects its service", () => {
    const client = { public: true, operations: ["trigger"] };
    const result = normalizeCompilation({
      extracted: [taskExport({ client, service: "default" })],
    });
    const [job] = jobsOf(result);
    expect(job?.value).toMatchObject({ client, service: "default", private: false });
    expect(errors(result).map((diagnostic) => diagnostic.message)).not.toContain(
      "Private jobs cannot be publicly exposed.",
    );
  });

  test("two job files for one task still work, and no implicit job is made", () => {
    const result = normalizeCompilation({
      extracted: [
        taskExport(),
        jobExport("cleanupOrders", "orders.cleanup", { default: true }),
        jobExport("nightlyCleanup", "orders.nightly-cleanup"),
      ],
    });
    expect(errors(result)).toEqual([]);
    expect(
      jobsOf(result)
        .map((job) => job.id)
        .sort(),
    ).toEqual(["orders.cleanup", "orders.nightly-cleanup"]);
  });

  test("a task with job and a job file that is its default fails, naming both", () => {
    const result = normalizeCompilation({
      extracted: [
        taskExport({ schedules: [schedule] }),
        jobExport("cleanupOrders", "orders.cleanup-job"),
      ],
    });
    const conflict = errors(result).find((diagnostic) => diagnostic.message.includes("sets job"));
    expect(conflict).toMatchObject({ code: "RELKIT_JOB_BINDING_INVALID" });
    expect(conflict?.message).toContain(taskFile);
    expect(conflict?.message).toContain("src/services/orders/jobs/cleanupOrders.job.ts");
  });
});
