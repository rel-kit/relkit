/**
 * `relkit rename` (design D15): a preview by default, `--write` under a migration record, refusal of a
 * taken name or another service's name, consent for a stored ID data is keyed by, and a failing edit
 * that leaves the project as it was.
 */
import { expect, test } from "bun:test";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { runCli } from "../../src/main.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const SERVICE = `import { defineService } from "relkit";

export const orders = defineService({
  functions: ["orders.getOrder"],
  tasks: ["orders.exportOrders"],
  jobs: ["orders.exportOrders"],
});
`;

const FILES: Record<string, string> = {
  "src/services/orders/service.ts": SERVICE,
  "src/services/orders/functions/get-order.function.ts": `import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export const getOrder = defineFunction({
  input: s.object({ id: s.string() }),
  output: s.object({ id: s.string() }),
  handler: async (input) => ({ id: input.id }),
});
`,
  "src/services/orders/functions/list-orders.function.ts": `import { defineFunction } from "relkit";
import { s } from "relkit/schema";
import { getOrder } from "./get-order.function.js";

export const listOrders = defineFunction({
  input: s.object({}),
  output: s.object({ via: s.string() }),
  handler: async () => ({ via: getOrder.id }),
});
`,
  "src/services/orders/tasks/export-orders.task.ts": `import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export const exportOrders = defineTask({
  version: "1",
  input: s.object({}),
  output: s.object({ exported: s.number() }),
  handler: async () => ({ exported: 0 }),
});
`,
  "src/services/orders/jobs/export-orders.job.ts": `import { defineJob } from "relkit/jobs";
import { exportOrders as exportOrdersTask } from "../tasks/export-orders.task.js";

export const exportOrders = defineJob({
  id: "orders.export-orders",
  name: "exportOrders",
  task: exportOrdersTask,
});
`,
};

async function project() {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await rm(join(root, "src"), { recursive: true });
  // A job runs on a Postgres database.
  await writeFile(
    join(root, "relkit.config.ts"),
    `import { defineApp, defineEnv, env as envFactory } from "relkit";
import { postgres } from "@relkit/postgres";

const env = defineEnv({ SERVICE_PORT: envFactory.port().default(3000) });
export default defineApp({ id: "minimal-app", env, database: { default: postgres() } });
`,
  );
  for (const [path, text] of Object.entries(FILES)) {
    await mkdir(join(root, path, ".."), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

async function cli(root: string, args: readonly string[]) {
  const lines: string[] = [];
  const code = await runCli(["--json", ...args, "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
  });
  const output = lines.join("\n");
  return { code, output, json: JSON.parse(lines.at(-1) ?? "{}") as Record<string, unknown> };
}

const read = (root: string, path: string) => readFile(join(root, path), "utf8");
const snapshot = async (root: string) =>
  Object.fromEntries(
    await Promise.all(
      Object.keys(FILES).map(async (path) => [
        path,
        existsSync(join(root, path)) ? await read(root, path) : undefined,
      ]),
    ),
  );

test("a function is renamed with its file, export, imports and list entry, and check passes", async () => {
  const root = await project();
  expect((await cli(root, ["check"])).code).toBe(0);
  const result = await cli(root, [
    "rename",
    "function",
    "orders.getOrder",
    "orders.fetchOrder",
    "--write",
  ]);
  expect(result.code, result.output).toBe(0);
  const dir = "src/services/orders/functions";
  expect(existsSync(join(root, dir, "get-order.function.ts"))).toBe(false);
  expect(await read(root, `${dir}/fetch-order.function.ts`)).toContain("export const fetchOrder =");
  const lister = await read(root, `${dir}/list-orders.function.ts`);
  expect(lister).toContain('import { fetchOrder } from "./fetch-order.function.js";');
  expect(lister).toContain("via: fetchOrder.id");
  expect(await read(root, "src/services/orders/service.ts")).toContain(
    'functions: ["orders.fetchOrder"]',
  );
  const check = await cli(root, ["check"]);
  expect(check.code, check.output).toBe(0);
});

test("the preview lists the move and every edit with file and line, and changes nothing", async () => {
  const root = await project();
  const before = await snapshot(root);
  const result = await cli(root, ["rename", "function", "orders.getOrder", "orders.fetchOrder"]);
  expect(result.code, result.output).toBe(0);
  expect(result.json).toMatchObject({
    status: "preview",
    move: {
      from: "src/services/orders/functions/get-order.function.ts",
      to: "src/services/orders/functions/fetch-order.function.ts",
    },
  });
  const files = (result.json.edits as { file: string; line: number }[]).map(
    ({ file, line }) => `${file}:${line}`,
  );
  expect(files).toContain("src/services/orders/service.ts:4");
  expect(files).toContain("src/services/orders/functions/list-orders.function.ts:3");
  expect(await snapshot(root)).toEqual(before);
});

test("a taken name or another service's name is refused", async () => {
  const root = await project();
  await writeFile(
    join(root, "src/services/orders/functions/fetch-order.function.ts"),
    FILES["src/services/orders/functions/get-order.function.ts"]!.replace("getOrder", "fetchOrder"),
  );
  const taken = await cli(root, [
    "rename",
    "function",
    "orders.getOrder",
    "orders.fetchOrder",
    "--write",
  ]);
  expect(taken.code).not.toBe(0);
  expect(taken.output).toContain("RELKIT_RENAME_TAKEN");
  expect(taken.output).toContain("src/services/orders/functions/fetch-order.function.ts");
  const other = await cli(root, [
    "rename",
    "function",
    "orders.getOrder",
    "billing.getOrder",
    "--write",
  ]);
  expect(other.code).not.toBe(0);
  expect(other.output).toContain("RELKIT_RENAME_SERVICE");
});

test("a task renames only the task when a job shares its name", async () => {
  const root = await project();
  const result = await cli(root, [
    "rename",
    "task",
    "orders.exportOrders",
    "orders.exportAllOrders",
    "--write",
    "--accept-identity-change",
  ]);
  expect(result.code, result.output).toBe(0);
  expect(await read(root, "src/services/orders/tasks/export-all-orders.task.ts")).toContain(
    "export const exportAllOrders =",
  );
  const job = await read(root, "src/services/orders/jobs/export-orders.job.ts");
  expect(job).toContain(
    'import { exportAllOrders as exportOrdersTask } from "../tasks/export-all-orders.task.js";',
  );
  expect(job).toContain('name: "exportOrders"');
  expect(job).toContain("export const exportOrders =");
  const service = await read(root, "src/services/orders/service.ts");
  expect(service).toContain('tasks: ["orders.exportAllOrders"]');
  expect(service).toContain('jobs: ["orders.exportOrders"]');
  expect(result.output).toContain("no longer route to orders.exportAllOrders");
  const check = await cli(root, ["check"]);
  expect(check.code, check.output).toBe(0);
});

test("a task without --accept-identity-change changes nothing and says what is keyed by its ID", async () => {
  const root = await project();
  const before = await snapshot(root);
  const result = await cli(root, [
    "rename",
    "task",
    "orders.exportOrders",
    "orders.exportAllOrders",
    "--write",
  ]);
  expect(result.code).not.toBe(0);
  expect(result.output).toContain("RELKIT_RENAME_IDENTITY");
  expect(result.output).toContain("Runs, schedules and deduplication are keyed by the task's ID");
  expect(result.output).toContain("--accept-identity-change");
  expect(await snapshot(root)).toEqual(before);
});

test("a job keeps its stored ID in step with its name", async () => {
  const root = await project();
  const result = await cli(root, [
    "rename",
    "job",
    "orders.exportOrders",
    "orders.nightlyExport",
    "--write",
    "--accept-identity-change",
  ]);
  expect(result.code, result.output).toBe(0);
  const job = await read(root, "src/services/orders/jobs/export-orders.job.ts");
  expect(job).toContain('id: "orders.nightly-export"');
  expect(job).toContain('name: "nightlyExport"');
  expect(job).toContain("export const nightlyExport =");
  expect(await read(root, "src/services/orders/service.ts")).toContain(
    'jobs: ["orders.nightlyExport"]',
  );
});

test("a failing edit leaves the project unchanged", async () => {
  const root = await project();
  const before = await snapshot(root);
  // The service file is written after the moved function file, so its folder refusing writes fails
  // the rename part-way.
  const folder = join(root, "src/services/orders");
  await chmod(join(folder, "service.ts"), 0o444);
  await chmod(folder, 0o555);
  let result: Awaited<ReturnType<typeof cli>>;
  try {
    result = await cli(root, [
      "rename",
      "function",
      "orders.getOrder",
      "orders.fetchOrder",
      "--write",
    ]);
  } finally {
    await chmod(folder, 0o755);
    await chmod(join(folder, "service.ts"), 0o644);
  }
  expect(result.code).not.toBe(0);
  expect(await snapshot(root)).toEqual(before);
  expect(existsSync(join(root, "src/services/orders/functions/fetch-order.function.ts"))).toBe(
    false,
  );
});

test("a move onto a file another descriptor owns is refused", async () => {
  const root = await project();
  const path = "src/services/orders/functions/fetch-order.function.ts";
  await writeFile(
    join(root, path),
    FILES["src/services/orders/functions/get-order.function.ts"]!.replace(
      "export const getOrder = defineFunction({",
      'export const lookup = defineFunction({\n  id: "orders.lookup",',
    ),
  );
  const before = await read(root, path);
  const result = await cli(root, [
    "rename",
    "function",
    "orders.getOrder",
    "orders.fetchOrder",
    "--write",
  ]);
  expect(result.code).not.toBe(0);
  expect(result.output).toContain("RELKIT_RENAME_TAKEN");
  expect(await read(root, path)).toBe(before);
});

test("a barrel's re-export follows the moved file and the new export", async () => {
  const root = await project();
  await writeFile(
    join(root, "src/services/orders/functions/index.ts"),
    'export { getOrder } from "./get-order.function.js";\n',
  );
  await writeFile(
    join(root, "src/services/orders/reader.ts"),
    'import { getOrder } from "./functions/index.js";\nexport const reader = getOrder;\n',
  );
  const result = await cli(root, [
    "rename",
    "function",
    "orders.getOrder",
    "orders.fetchOrder",
    "--write",
  ]);
  expect(result.code, result.output).toBe(0);
  expect(await read(root, "src/services/orders/functions/index.ts")).toBe(
    'export { fetchOrder as getOrder } from "./fetch-order.function.js";\n',
  );
  expect(await read(root, "src/services/orders/reader.ts")).toContain(
    'import { getOrder } from "./functions/index.js";',
  );
});

test("a reserved word or a malformed name is refused as invalid", async () => {
  const root = await project();
  const reserved = await cli(root, ["rename", "function", "orders.getOrder", "orders.delete"]);
  expect(reserved.output).toContain("RELKIT_RENAME_INVALID");
  const malformed = await cli(root, ["rename", "function", "orders.getOrder", "fetchOrder"]);
  expect(malformed.output).toContain("RELKIT_RENAME_INVALID");
});

test("a function of a map service is refused with the way forward", async () => {
  const root = await project();
  await writeFile(
    join(root, "src/services/orders/service.ts"),
    `import { defineService } from "relkit";
import { getOrder } from "./functions/get-order.function.js";

export const orders = defineService({ functions: { getOrder } });
`,
  );
  const result = await cli(root, ["rename", "function", "orders.getOrder", "orders.fetchOrder"]);
  expect(result.code).not.toBe(0);
  expect(result.output).toContain("RELKIT_RENAME_MAP_SERVICE");
});
