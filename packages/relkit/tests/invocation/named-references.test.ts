/**
 * References written as names (design D10) resolve at run time, once the generated manifest binds the
 * descriptor they name, to what the import gave: a job's task and durable routing, a tool's function
 * schemas, an agent tool's stored ID and declared errors. A rate limit's store is checked for shape.
 */
import { describe, expect, test } from "vitest";
import { defineError, defineFunction } from "../../src/functions/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { defineJob, isJobDescriptor } from "../../src/jobs/define-job.js";
import { defineTask } from "../../src/jobs/define-task.js";
import { resolveTaskBinding } from "../../src/jobs/resolve-binding.js";
import { namedToolEntry } from "../../src/agents/named-tools.js";
import { copyRateLimit } from "../../src/routes/route-options.js";
import { http } from "../../src/routes/index.js";
import { s } from "../../src/schema/index.js";
import { defineTool } from "../../src/tools/define-tool.js";

describe("a job by name", () => {
  const task = defineTask({
    id: "named.export-orders",
    version: "1",
    input: s.object({ since: s.string() }),
    output: s.number(),
    handler: () => 0,
  });
  const options = {
    name: "exportNamedOrders",
    id: "named.export-orders",
    connection: "jobs",
    schedules: [{ id: "nightly", cron: "0 0 * * *", timezone: "UTC", input: { since: "a" } }],
    client: { public: true, operations: ["trigger"] },
  } as const;

  test("is a job before the bind, and has the same task and durable routing after it", () => {
    const named = defineJob({ ...options, task: "named.exportOrders" });
    expect(isJobDescriptor(named)).toBe(true);
    expect((named as { taskName?: string }).taskName).toBe("named.exportOrders");
    bindDescriptorIdentity(task, "named.export-orders");
    const imported = defineJob({ ...options, task });
    expect(named.task).toBe(task);
    for (const field of [
      "id",
      "name",
      "service",
      "input",
      "output",
      "execution",
      "schedules",
      "client",
    ] as const)
      expect(named[field]).toEqual(imported[field]);
    // The routing, without the job object: a named job has a getter for every task field, an
    // imported one only the fields its task sets.
    const route = (job: typeof named) => {
      const { job: _job, ...binding } = resolveTaskBinding({
        task,
        jobs: [job as never],
        profiles: ["jobs"],
      }) as unknown as Record<string, unknown>;
      return binding;
    };
    expect(route(named)).toEqual(route(imported as never));
    expect(route(named)).toMatchObject({
      taskId: "named.export-orders",
      jobId: "named.export-orders",
    });
  });

  test("checks its schedules against the task's input once bound", () => {
    const wrong = defineJob({
      name: "wrongSchedule",
      task: "named.exportOrders",
      schedules: [{ id: "bad", cron: "0 0 * * *", timezone: "UTC", input: { since: 1 } as never }],
    });
    bindDescriptorIdentity(task, "named.export-orders");
    expect(() => wrong.task).toThrow();
  });

  test("refuses a task that is not a name", () => {
    expect(() => defineJob({ name: "badTask", task: "export orders" as never })).toThrow(
      /not a name/,
    );
  });
});

describe("a tool by target name", () => {
  test("has its function's schemas and errors once the function is bound", () => {
    const missing = defineError({ id: "named.missing", data: s.object({}), message: "Missing" });
    const getOrder = defineFunction({
      id: "named.get-order",
      input: s.object({ orderId: s.string() }),
      output: s.object({ total: s.number() }),
      errors: [missing],
      handler: () => ({ total: 1 }),
    });
    const options = {
      description: "Read an order",
      sideEffect: "read",
      approval: "never",
    } as const;
    const named = defineTool({ ...options, id: "named.lookup", target: "named.getOrder" });
    expect(named.target).toBeUndefined();
    bindDescriptorIdentity(getOrder, "named.get-order");
    const imported = defineTool({ ...options, id: "named.lookup-imported", target: getOrder });
    expect(named.target).toEqual(imported.target);
    expect(named.approval).toBe(imported.approval);
  });
});

describe("an agent's tool by name", () => {
  test("refers to the bound tool's stored ID, and to its name before", () => {
    const fn = defineFunction({
      id: "named.find",
      input: s.object({}),
      output: s.object({}),
      handler: () => ({}),
    });
    const tool = defineTool({
      target: fn,
      description: "Find",
      sideEffect: "read",
      approval: "never",
    });
    const entry = namedToolEntry("named.findTool");
    expect(entry.ref).toEqual({ kind: "tool", id: "named.findTool" });
    bindDescriptorIdentity(tool, "named.find-tool");
    expect(entry.ref).toEqual({ kind: "tool", id: "named.find-tool" });
    expect(entry.name).toBe("named.findTool");
  });
});

describe("declared errors by name", () => {
  test("are the errors an import declares", () => {
    const notFound = defineError({
      id: "named.not-found",
      data: s.object({}),
      message: "Not found",
    });
    const fn = defineFunction({
      id: "named.cancel",
      input: s.object({}),
      output: s.object({}),
      errors: ["named.notFound"],
      handler: () => ({}),
    });
    expect(fn.errors).toEqual([notFound]);
    expect((fn as { declaredErrors?: unknown }).declaredErrors).toEqual(["named.notFound"]);
  });
});

describe("a rate limit's store by name", () => {
  test("is kept for the compiler, which resolves the cache", () => {
    const policy = copyRateLimit({
      limit: 1,
      windowMs: 1_000,
      key: http.header("x"),
      store: "named.rateLimits",
    });
    expect(policy?.store).toBe("named.rateLimits");
    expect(() =>
      copyRateLimit({
        limit: 1,
        windowMs: 1_000,
        key: http.header("x"),
        store: "rate limits" as never,
      }),
    ).toThrow(/rateLimit.store/);
  });
});
