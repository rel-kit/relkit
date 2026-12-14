/**
 * A job's name defaults to its word (TJ-044, design D12): a job without `name` and `id` is named
 * after its file and stored under that name, a job with an `id` is named after the `id`'s last
 * segment, and a default name meets the rule of unique job names like a declared one.
 */
import { describe, expect, test } from "bun:test";
import { defineJob, defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const schema = { $relkit: "schema", jsonSchema: { type: "object" } };
const taskRef = (id: string) => ({
  kind: "task",
  id,
  ref: { kind: "task", id },
  version: "1",
  input: schema,
  output: schema,
});

function taskExport(service: string, word: string) {
  const id = `${service}.${word}`;
  const file = `src/services/${service}/tasks/${word}.task.ts`;
  return {
    descriptor: {
      kind: "task",
      id,
      ref: { kind: "task", id },
      metadata: { input: schema, output: schema, version: "1", execution: "durable" },
    },
    exportName: word,
    exportKind: "named" as const,
    source: { file, line: 1, column: 1 },
    reference: {
      generationId: "test",
      descriptorId: id,
      kind: "task",
      module: file,
      exportName: word,
    },
  };
}

/** A job as the evaluator sees one without `name` and `id`: both are the same unbound ID. */
function namelessJob(file: string, exportName: string, unbound: string, taskId: string) {
  return {
    descriptor: {
      kind: "job",
      id: unbound,
      ref: { kind: "job", id: unbound },
      metadata: { name: unbound, task: taskRef(taskId) },
    },
    exportName,
    exportKind: "named" as const,
    source: { file, line: 1, column: 1 },
    reference: {
      generationId: "test",
      descriptorId: unbound,
      kind: "job",
      module: file,
      exportName,
    },
  };
}

const jobsOf = (result: ReturnType<typeof normalizeCompilation>) =>
  result.descriptors.filter((descriptor) => descriptor.kind === "job");

describe("a job's default name", () => {
  test("a second job for a task takes its file's word as its name and stored ID", () => {
    const result = normalizeCompilation({
      extracted: [
        taskExport("orders", "exportOrders"),
        namelessJob(
          "src/services/orders/jobs/nightly-export.job.ts",
          "nightlyExport",
          "unbound.7",
          "orders.exportOrders",
        ),
      ],
    });
    expect(result.diagnostics.filter((entry) => entry.severity === "error")).toEqual([]);
    const job = jobsOf(result).find((entry) => entry.id === "nightlyExport");
    expect(job?.value).toMatchObject({ name: "nightlyExport", id: "nightlyExport" });
    const manifest = JSON.parse(result.outputs.jobsManifest ?? "{}") as Record<string, any>;
    expect(manifest.nameToId).toMatchObject({ nightlyExport: "nightlyExport" });
  });

  test("two services with a nameless cleanup job fail as two jobs with one name", () => {
    const result = normalizeCompilation({
      extracted: [
        taskExport("orders", "cleanupOrders"),
        taskExport("carts", "cleanupCarts"),
        namelessJob(
          "src/services/orders/jobs/cleanup.job.ts",
          "cleanup",
          "unbound.1",
          "orders.cleanupOrders",
        ),
        namelessJob(
          "src/services/carts/jobs/cleanup.job.ts",
          "cleanup",
          "unbound.2",
          "carts.cleanupCarts",
        ),
      ],
    });
    const errors = result.diagnostics.filter((entry) => entry.severity === "error");
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.map((entry) => entry.suggestion ?? "").join(" ")).toContain("declare");
  });

  test("defineJob names a job with an id after the id's last segment", () => {
    const task = defineTask({
      id: "orders.cleanup",
      version: "1",
      input: s.object({}),
      output: s.object({}),
      handler: async () => ({}),
    });
    const job = defineJob({ id: "orders.nightly-cleanup", task });
    expect(job.name).toBe("nightlyCleanup");
    expect(job.id).toBe("orders.nightly-cleanup");
    const nameless = defineJob({ task });
    // Unbound until the manifest binds the ID to the file's word.
    expect(nameless.name).toBeUndefined();
    expect(nameless.id.startsWith("unbound.")).toBe(true);
  });
});
