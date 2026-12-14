/**
 * `RELKIT_IDENTITY_MOVED` (design D15): a durable descriptor without `id` that is renamed by hand
 * between two checks on this machine is reported with both IDs and both fixes; one with a declared
 * `id` is not, and a project with no earlier check reports nothing.
 */
import { expect, test } from "bun:test";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../src/main.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const CACHE = (id: string) => `import { defineCache } from "relkit";
import { s } from "relkit/schema";

export const prices = defineCache({${id}
  connection: "default",
  key: s.object({ sku: s.string() }),
  value: s.object({ cents: s.number() }),
  defaultTtlMs: 1_000,
  maxTtlMs: 5_000,
});
`;

async function project(id = "") {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await rm(join(root, "src"), { recursive: true });
  await writeFile(
    join(root, "relkit.config.ts"),
    `import { defineApp, defineEnv, env as envFactory } from "relkit";
import { redis } from "@relkit/redis";

const env = defineEnv({ SERVICE_PORT: envFactory.port().default(3000) });
export default defineApp({ id: "minimal-app", env, cache: { default: redis() } });
`,
  );
  await mkdir(join(root, "src/services/orders/cache"), { recursive: true });
  await writeFile(
    join(root, "src/services/orders/service.ts"),
    `import { defineService } from "relkit";\n\nexport const orders = defineService({});\n`,
  );
  await writeFile(join(root, "src/services/orders/cache/prices.cache.ts"), CACHE(id));
  return root;
}

async function check(root: string) {
  const lines: string[] = [];
  const code = await runCli(["--json", "check", "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
  });
  const result = JSON.parse(lines.at(-1) ?? "{}") as {
    diagnostics?: { code: string; message: string; suggestion?: string }[];
  };
  return { code, output: lines.join("\n"), diagnostics: result.diagnostics ?? [] };
}

const moved = (diagnostics: { code: string }[]) =>
  diagnostics.filter(({ code }) => code === "RELKIT_IDENTITY_MOVED");

const renameByHand = (root: string) =>
  rename(
    join(root, "src/services/orders/cache/prices.cache.ts"),
    join(root, "src/services/orders/cache/unit-prices.cache.ts"),
  );

test("a cache file renamed by hand warns with both IDs and both fixes", async () => {
  const root = await project();
  const first = await check(root);
  expect(first.code, first.output).toBe(0);
  expect(moved(first.diagnostics)).toEqual([]);
  await renameByHand(root);
  const second = await check(root);
  const [warning, ...rest] = moved(second.diagnostics);
  expect(rest).toEqual([]);
  expect(warning?.message).toContain("orders.unitPrices");
  expect(warning?.message).toContain("orders.prices");
  expect(warning?.message).toContain("Cache entries are keyed by the cache's ID");
  expect(warning?.suggestion).toContain('id: "prices"');
  expect(warning?.suggestion).toContain("relkit rename cache");
  const third = await check(root);
  expect(moved(third.diagnostics)).toEqual([]);
});

test("a renamed file whose id is declared does not warn", async () => {
  const root = await project('\n  id: "orders.prices",');
  expect((await check(root)).code).toBe(0);
  await renameByHand(root);
  expect(moved((await check(root)).diagnostics)).toEqual([]);
});

test("a project with no earlier check reports nothing", async () => {
  const root = await project();
  await renameByHand(root);
  expect(moved((await check(root)).diagnostics)).toEqual([]);
});
