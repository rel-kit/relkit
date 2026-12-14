/**
 * Rule `task-job` (design D12): a job file that is the job its task makes folds into the task's
 * `job` option and is removed; any other job file stays, and the rule says why. Running the whole
 * rule list keeps the job's name, durable ID and schedule IDs.
 */
import { describe, expect, test } from "bun:test";
import { applyCodeRules } from "../../../src/migration/code-apply.js";
import { codeRules } from "../../../src/migration/code-rules/index.js";
import { taskJobRule } from "../../../src/migration/code-rules/task-job.js";
import { testContext } from "./fixture.js";

const root = "src/services/orders";
const servicePath = `${root}/service.ts`;
const service =
  'import { defineService } from "relkit";\nexport const orders = defineService({});\n';
const taskPath = `${root}/tasks/cleanup.task.ts`;
const task = `import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export const cleanup = defineTask({
  id: "orders.cleanup",
  version: "1",
  input: s.object({ before: s.string() }),
  output: s.object({ removed: s.number() }),
  handler: async () => ({ removed: 0 }),
});
`;
const jobPath = `${root}/jobs/cleanup.job.ts`;
const job = (name: string, extra = "") => `/** Runs the cleanup daily. */
import { defineJob } from "relkit/jobs";

export const cleanupJob = defineJob({
  name: "${name}",
  id: "orders.cleanup",
  task: "orders.cleanup",
  schedules: [
    {
      id: "dailyCleanup",
      cron: "0 0 * * *",
      input: { before: "30 days ago" },
    },
  ],${extra}
});
`;

function sourcesWith(jobText: string, more: readonly [string, string][] = []) {
  return new Map<string, string>([
    [servicePath, service],
    [taskPath, task],
    [jobPath, jobText],
    ...more,
  ]);
}

describe("task-job", () => {
  test("folds the job its task makes into the task and removes the file", () => {
    const sources = sourcesWith(job("cleanup"));
    const context = testContext({ sources });
    expect(taskJobRule.apply({ path: jobPath, text: job("cleanup") }, context)).toMatchObject({
      removed: true,
    });
    const folded = taskJobRule.apply({ path: taskPath, text: task }, context).text;
    expect(folded).toBe(`import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export const cleanup = defineTask({
  id: "orders.cleanup",
  version: "1",
  input: s.object({ before: s.string() }),
  output: s.object({ removed: s.number() }),
  job: {
    schedules: [
      {
        id: "dailyCleanup",
        cron: "0 0 * * *",
        input: { before: "30 days ago" },
      },
    ],
  },
  handler: async () => ({ removed: 0 }),
});
`);
  });

  test("over the whole rule list, the schedule ID and the task's ID stay, and a second run changes nothing", () => {
    const files = [...sourcesWith(job("cleanup"))].map(([path, text]) => ({ path, text }));
    const first = applyCodeRules(
      files,
      testContext({ sources: new Map(files.map((f) => [f.path, f.text])) }),
      codeRules,
    );
    expect(first.changes.find((change) => change.path === jobPath)).toMatchObject({
      removed: true,
    });
    const after = first.changes.find((change) => change.path === taskPath)?.after ?? "";
    // `id-word` drops the id the file's word gives: the task is still stored as orders.cleanup.
    expect([...after.matchAll(/\bid: "([^"]+)"/g)].map((match) => match[1])).toEqual([
      "dailyCleanup",
    ]);
    expect(after).toContain("export const cleanup = defineTask(");
    const next = files
      .filter((file) => file.path !== jobPath)
      .map((file) => (file.path === taskPath ? { path: file.path, text: after } : file));
    const second = applyCodeRules(
      next,
      testContext({ sources: new Map(next.map((f) => [f.path, f.text])) }),
      codeRules,
    );
    expect(second.changes.filter((change) => change.path === taskPath)).toEqual([]);
  });

  test("keeps a job whose name is not the task's export name, and says why", () => {
    const context = testContext({ sources: sourcesWith(job("cleanupOrders")) });
    const result = taskJobRule.apply({ path: jobPath, text: job("cleanupOrders") }, context);
    expect(result.removed).toBeUndefined();
    expect(result.findings.map(({ message }) => message)).toEqual([
      'Kept: its name "cleanupOrders" is not cleanup, the name of the job its task makes.',
    ]);
    expect(taskJobRule.apply({ path: taskPath, text: task }, context).text).toBe(task);
  });

  test("keeps a job whose id is not the task's ID", () => {
    const text = job("cleanup").replace('id: "orders.cleanup"', 'id: "orders.cleanup-job"');
    const context = testContext({ sources: sourcesWith(text) });
    expect(
      taskJobRule.apply({ path: jobPath, text }, context).findings.map(({ message }) => message),
    ).toEqual([
      'Kept: its id "orders.cleanup-job" is not orders.cleanup, the ID of the job its task makes.',
    ]);
  });

  test("keeps a job other code lists by name, or that has an option a task's job does not take", () => {
    const route = [
      "src/routes/cleanup/route.ts",
      'export const deps = { jobs: ["orders.cleanupJob"] };\n',
    ] as const;
    const listed = taskJobRule.apply(
      { path: jobPath, text: job("cleanup") },
      testContext({ sources: sourcesWith(job("cleanup"), [route]) }),
    );
    expect(listed.findings.map(({ message }) => message)).toEqual([
      "Kept: src/routes/cleanup/route.ts uses this job by its name.",
    ]);
    const extra = job("cleanup", "\n  default: true,");
    const other = taskJobRule.apply(
      { path: jobPath, text: extra },
      testContext({ sources: sourcesWith(extra) }),
    );
    expect(other.findings.map(({ message }) => message)).toEqual([
      "Kept: the job has default, which a task's job does not take.",
    ]);
  });

  test("keeps a job whose moved options use a name the job file imports", () => {
    const text = job("cleanup")
      .replace(
        'import { defineJob } from "relkit/jobs";',
        'import { daily, defineJob } from "relkit/jobs";',
      )
      .replace('cron: "0 0 * * *"', "cron: daily");
    const context = testContext({ sources: sourcesWith(text) });
    const result = taskJobRule.apply({ path: jobPath, text }, context);
    expect(result.removed).toBeUndefined();
    expect(result.findings.map(({ message }) => message)).toEqual([
      "Kept: its options use daily, which the job file imports and the task file may not.",
    ]);
    expect(taskJobRule.apply({ path: taskPath, text: task }, context).text).toBe(task);
  });

  test("removes a job with nothing to move and leaves the task without job", () => {
    const text = `import { defineJob } from "relkit/jobs";
export const cleanupJob = defineJob({ name: "cleanup", id: "orders.cleanup", task: "orders.cleanup" });
`;
    const context = testContext({ sources: sourcesWith(text) });
    expect(taskJobRule.apply({ path: jobPath, text }, context).removed).toBe(true);
    expect(taskJobRule.apply({ path: taskPath, text: task }, context).text).toBe(task);
  });
});
