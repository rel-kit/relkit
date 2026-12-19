/**
 * The guard rails of the import commands (design D16 and D23, Labs), against a hand-written installed
 * package: `--update` never writes a second option key; `remove service` deletes only the mount
 * files the commands write and names the rest, sibling imports included; a suggested route never
 * collides with a method and path already served, nor leaves `src/routes`; the import flags belong
 * to `add service`; a declined sibling gets its command; and `--json` prints one document.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExportContract } from "relkit/services";
import { parseAddArguments } from "../../packages/cli/src/scaffolding/add-options-parser.ts";
import { contract, importApp, run, upgrade } from "./add-import-fixture.ts";

const SINGLE = `  cache: { default: redis() },\n  storage: { default: s3() },`;
const FROM = ["add", "service", "payments", "--from", "@acme/moyasar"];
const FLAGS = ["--no-middleware", "--no-routes"];
const SERVICE = "src/services/payments/service.ts";

/** A contract whose only suggested mount is `GET <path>` to `charge`. */
function routeContract(path: string): ExportContract {
  const mounts = [
    { kind: "route" as const, target: "moyasar.charge", method: "GET", path, options: {} },
  ];
  return contract("moyasar", { mounts });
}

test("--update with an entry flag for a key already written fails, unless it names the same entry", async () => {
  const root = await importApp({ moyasar: contract() });
  const first = await run(root, [...FROM, "--cache", "fast", "--storage", "uploads", ...FLAGS]);
  expect(first.code, first.output).toBe(0);
  const before = await readFile(join(root, SERVICE), "utf8");
  await upgrade(root, { moyasar: contract() });
  const other = await run(root, [...FROM, "--update", "--cache", "slow", ...FLAGS]);
  expect(other.code).toBe(2);
  expect(other.output).toContain(
    `RELKIT_ADD_USAGE: ${SERVICE} already sets cache. To use slow, edit the value in ${SERVICE}.`,
  );
  expect(await readFile(join(root, SERVICE), "utf8")).toBe(before);
  const same = await run(root, [...FROM, "--update", "--cache", "fast", ...FLAGS]);
  expect(same.code, same.output).toBe(0);
  expect(await readFile(join(root, SERVICE), "utf8")).toBe(before);
});

test("remove service keeps a route file it did not write and names sibling imports", async () => {
  const handler = `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "payments.charge", handler: async () => new Response("mine") },
});
`;
  const sibling = `import { plans as source } from "@acme/moyasar";
import { importService } from "relkit/services";

export const plans = importService(source, { services: { moyasar: "payments" } });
`;
  const root = await importApp({ moyasar: contract() }, SINGLE, {
    "src/routes/custom/route.ts": handler,
    "src/services/plans/service.ts": sibling,
  });
  expect((await run(root, [...FROM, "--yes"])).code).toBe(0);
  const result = await run(root, ["remove", "service", "payments"]);
  expect(result.code, result.output).toBe(0);
  expect(existsSync(join(root, "src/routes/payments/webhook/route.ts"))).toBe(false);
  expect(await readFile(join(root, "src/routes/custom/route.ts"), "utf8")).toBe(handler);
  expect(result.output).toContain(
    "Still refers to payments:\n  src/routes/custom/route.ts\n  src/services/plans/service.ts",
  );
});

test("a suggested route whose method and path is already served fails headless and asks at a terminal", async () => {
  const existing = {
    "src/routes/payments/[paymentId]/route.ts":
      'import { defineRoutes } from "relkit/routes";\n\nexport const routes = defineRoutes({ GET: "shop.get" });\n',
  };
  const root = await importApp({ moyasar: routeContract("/:id") }, SINGLE, existing);
  const headless = await run(root, [...FROM, "--routes"]);
  expect(headless.code).toBe(1);
  expect(headless.output).toContain(
    "RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT: GET /payments/:id is already served, so the routes under /payments would collide with it.",
  );
  expect(existsSync(join(root, "src/services/payments"))).toBe(false);
  const asked = await run(root, FROM, [true, "", "/billing"]);
  expect(asked.code, asked.output).toBe(0);
  expect(asked.asked.at(-1)).toEqual({
    kind: "text",
    message: "GET /payments/:id is already served. Another prefix for the routes",
  });
  expect(await readFile(join(root, "src/routes/billing/[id]/route.ts"), "utf8")).toContain(
    'GET: "payments.charge",',
  );
});

test("a route path with a . or .. segment is refused before anything is written", async () => {
  const prefixed = await importApp({ moyasar: routeContract("/:id") }, SINGLE);
  const flag = await run(prefixed, [...FROM, "--routes", "/../x"]);
  expect(flag.code).toBe(2);
  expect(flag.output).toContain(
    "RELKIT_ADD_USAGE: GET /../x/:id is not a route path RelKit can serve, so nothing was written.",
  );
  expect(existsSync(join(prefixed, "src/services/payments"))).toBe(false);
  const suggested = await importApp({ moyasar: routeContract("/../../escape") }, SINGLE);
  const mount = await run(suggested, [...FROM, "--routes"]);
  expect(mount.code).toBe(2);
  expect(mount.output).toContain("GET /payments/../../escape is not a route path RelKit can serve");
  expect(existsSync(join(suggested, "src/services/payments"))).toBe(false);
});

test("the import flags are unknown to every add kind but service", async () => {
  const root = await importApp({ moyasar: contract() }, SINGLE);
  const result = await run(root, ["add", "function", "refund", "--cache", "fast"]);
  expect(result.code).toBe(2);
  expect(result.output).toContain("--cache");
  for (const kind of ["function", "cache", "middleware", "database"])
    expect(() => parseAddArguments([kind, "x", "--update"])).toThrow(
      "Unknown add option: --update",
    );
  expect(parseAddArguments(["service", "x", "--from", "a", "--update"]).flags.has("update")).toBe(
    true,
  );
});

test("a declined sibling gives the command that imports it", async () => {
  const siblings = {
    moyasar: contract(),
    plans: contract("plans", { siblings: ["moyasar"], env: [] }),
  };
  const root = await importApp(siblings, SINGLE);
  const args = ["add", "service", "billing", "--from", "@acme/moyasar", "--export", "plans"];
  const result = await run(root, [...args, ...FLAGS], [false]);
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain(
    "Next: Import moyasar with relkit add service moyasar --from @acme/moyasar --export moyasar.",
  );
});

test("--json prints one document when the import creates a migration", async () => {
  const entity = { name: "Payment", table: "payments", columns: [] } as unknown;
  const entities = [entity] as ExportContract["entities"];
  const root = await importApp({ moyasar: contract("moyasar", { entities }) }, SINGLE);
  const result = await run(root, ["--json", ...FROM, ...FLAGS]);
  const documents = result.output.split("\n").filter((line) => line.startsWith("{"));
  expect(documents, result.output).toHaveLength(1);
  const document = JSON.parse(documents[0]!);
  expect(document).toHaveProperty("package", "@acme/moyasar");
  // The migration step failed here (no installed providers); its failure is part of the document.
  expect(document.error.code).toBe("RELKIT_DB_DEPENDENCY");
});

test("--update on an import whose options it cannot edit fails with the scaffold code", async () => {
  const root = await importApp({ moyasar: contract() }, SINGLE);
  expect((await run(root, [...FROM, ...FLAGS])).code).toBe(0);
  const text = await readFile(join(root, SERVICE), "utf8");
  await writeFile(
    join(root, SERVICE),
    text.replace(/importService\((\w+), \{[\s\S]*\}\);/u, "importService($1, options);"),
  );
  const hooks = {
    ...contract().hooks,
    getTaxRate: { description: "Returns the tax rate.", required: true, input: {}, output: {} },
  };
  await upgrade(root, { moyasar: contract("moyasar", { hooks }) });
  const result = await run(root, [...FROM, "--update", ...FLAGS]);
  expect(result.code).not.toBe(0);
  expect(result.output).toContain("RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE");
});
