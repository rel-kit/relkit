/**
 * The rest of an import's life (design D18 and D23, Labs), against a hand-written installed
 * package: `--all` and the offer to import a missing sibling, `--update` after an upgrade,
 * `relkit add middleware <service>.<word>` and `relkit remove service`. The drop migration of
 * `--drop-tables` and `relkit check` after a mount run on a really built package in
 * `tests/integration/imported-service-add.test.ts`.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { contract, importApp, run, upgrade } from "./add-import-fixture.ts";

const ENTRIES = `  cache: { default: redis() },\n  storage: { default: s3() },`;
const SIBLINGS = {
  moyasar: contract(),
  plans: contract("plans", { siblings: ["moyasar"], env: [] }),
};
const FLAGS = ["--no-middleware", "--no-routes"];

test("--all imports every export into its own folder, with siblings bound", async () => {
  const root = await importApp(SIBLINGS, ENTRIES);
  const result = await run(root, ["add", "service", "--from", "@acme/moyasar", "--all", ...FLAGS]);
  expect(result.code, result.output).toBe(0);
  expect(await readFile(join(root, "src/services/moyasar/service.ts"), "utf8")).toContain(
    'import { moyasar as moyasarExport } from "@acme/moyasar";',
  );
  const plans = await readFile(join(root, "src/services/plans/service.ts"), "utf8");
  expect(plans).toContain('  services: {\n    moyasar: "moyasar",\n  },');
  expect(result.output).toContain("Imported plans from @acme/moyasar 1.2.0 as plans.");
});

test("a missing sibling is offered first at a terminal, and fails headless", async () => {
  const args = [
    "add",
    "service",
    "billing",
    "--from",
    "@acme/moyasar",
    "--export",
    "plans",
    ...FLAGS,
  ];
  const headless = await run(await importApp(SIBLINGS, ENTRIES), args);
  expect(headless.code).toBe(1);
  expect(headless.output).toContain(
    "RELKIT_SERVICE_IMPORT_SIBLING_MISSING: billing calls moyasar of @acme/moyasar, which no folder imports, so nothing was written.",
  );
  const root = await importApp(SIBLINGS, ENTRIES);
  const offered = await run(root, args, [true]);
  expect(offered.code, offered.output).toBe(0);
  expect(offered.asked[0]).toEqual({
    kind: "confirm",
    message:
      "billing calls moyasar of @acme/moyasar, which no folder imports. Import it first into src/services/moyasar?",
  });
  expect(existsSync(join(root, "src/services/moyasar/service.ts"))).toBe(true);
  expect(existsSync(join(root, "src/services/billing/service.ts"))).toBe(true);
});

test("--update adds a stub for a new required hook and keeps every existing line", async () => {
  const root = await importApp({ moyasar: contract() }, ENTRIES);
  expect(
    (await run(root, ["add", "service", "payments", "--from", "@acme/moyasar", ...FLAGS])).code,
  ).toBe(0);
  const file = join(root, "src/services/payments/service.ts");
  // The developer writes the hook and a line of their own.
  const written = (await readFile(file, "utf8"))
    .replace(
      'throw new Error("Write the getCustomer hook in src/services/payments/service.ts.");',
      'return { email: "a@b.c" };',
    )
    .replace("export const payments", "// Mine.\nexport const payments");
  await writeFile(file, written);
  const hooks = {
    ...contract().hooks,
    getTaxRate: { description: "Returns the tax rate.", required: true, input: {}, output: {} },
  };
  const props = {
    type: "object",
    properties: { region: { type: "string" } },
    required: ["region"],
  };
  await upgrade(root, { moyasar: contract("moyasar", { hooks, props }) });
  const result = await run(root, [
    "add",
    "service",
    "payments",
    "--from",
    "@acme/moyasar",
    "--update",
    "--prop",
    "region=eu",
    ...FLAGS,
  ]);
  expect(result.code, result.output).toBe(0);
  const updated = await readFile(file, "utf8");
  for (const line of written.split("\n")) expect(updated).toContain(line);
  expect(updated)
    .toContain(`    // Required. Returns the tax rate. Typed from the export's contract.
    getTaxRate: {
      handler: async (_input) => {
        throw new Error("Write the getTaxRate hook in src/services/payments/service.ts.");
      },
    },
  },`);
  expect(updated).toContain('  props: {\n    region: "eu",\n  },');
  expect(result.output).toContain("Updated payments to @acme/moyasar 1.3.0.");
  expect(result.output).toContain(
    "Next: Write the getTaxRate hook in src/services/payments/service.ts.",
  );
});

test("--update with nothing new leaves the file untouched and says the import is up to date", async () => {
  const root = await importApp({ moyasar: contract() }, ENTRIES);
  expect(
    (await run(root, ["add", "service", "payments", "--from", "@acme/moyasar", ...FLAGS])).code,
  ).toBe(0);
  const file = join(root, "src/services/payments/service.ts");
  const before = await readFile(file, "utf8");
  await upgrade(root, { moyasar: contract() });
  const result = await run(root, [
    "add",
    "service",
    "payments",
    "--from",
    "@acme/moyasar",
    "--update",
    ...FLAGS,
  ]);
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("payments is up to date with @acme/moyasar 1.3.0.");
  expect(await readFile(file, "utf8")).toBe(before);
});

test("--update offers a suggested mount that is new, and checks the bindings again", async () => {
  const root = await importApp({ moyasar: contract("moyasar", { mounts: [] }) }, ENTRIES);
  expect(
    (
      await run(root, [
        "add",
        "service",
        "payments",
        "--from",
        "@acme/moyasar",
        "--cache",
        "default",
      ])
    ).code,
  ).toBe(0);
  const mounts = [
    {
      kind: "route" as const,
      target: "moyasar.refund",
      method: "POST",
      path: "/refund",
      options: {},
    },
  ];
  const requirements = [
    { kind: "cache", labels: ["default"] },
    { kind: "storage", labels: ["default"] },
    { kind: "email", labels: ["default"] },
  ];
  await upgrade(root, { moyasar: contract("moyasar", { mounts, requirements }) });
  await writeFile(
    join(root, "src/services/payments/service.ts"),
    (await readFile(join(root, "src/services/payments/service.ts"), "utf8")).replace(
      'cache: "default"',
      'cache: "gone"',
    ),
  );
  const result = await run(
    root,
    ["add", "service", "payments", "--from", "@acme/moyasar", "--update"],
    [true, ""],
  );
  expect(result.output).toContain("RELKIT_SERVICE_IMPORT_REQUIREMENT");
  await upgrade(root, { moyasar: contract("moyasar", { mounts }) });
  const offered = await run(
    root,
    ["add", "service", "payments", "--from", "@acme/moyasar", "--update"],
    [true, ""],
  );
  expect(offered.code, offered.output).toBe(0);
  expect(offered.asked[0]).toEqual({
    kind: "confirm",
    message: "Write the suggested routes (POST /refund -> payments.refund)?",
  });
  expect(existsSync(join(root, "src/routes/payments/refund/route.ts"))).toBe(true);
  expect(offered.output).toContain(
    "payments uses the cache entry gone, which no longer fits. Entries that fit: default.",
  );
});

test("relkit add middleware mounts any service's middleware, and lists them on an unknown name", async () => {
  const own = {
    "src/services/shop/service.ts":
      'import { defineService } from "relkit/services";\n\nexport const shop = defineService({ functions: [], middleware: ["shop.audit"] });\n',
  };
  const root = await importApp({ moyasar: contract() }, ENTRIES, own);
  expect(
    (await run(root, ["add", "service", "analytics", "--from", "@acme/moyasar", ...FLAGS])).code,
  ).toBe(0);
  const mounted = await run(root, [
    "add",
    "middleware",
    "analytics.verifySignature",
    "--path",
    "/api/*",
  ]);
  expect(mounted.code, mounted.output).toBe(0);
  expect(
    await readFile(
      join(root, "src/routes/middleware/analytics-verify-signature.middleware.ts"),
      "utf8",
    ),
  ).toContain('defineMiddleware("/api/*", "analytics.verifySignature")');
  const suggested = await run(root, ["add", "middleware", "shop.audit"], ["/shop/*"]);
  expect(suggested.code, suggested.output).toBe(0);
  expect(
    await readFile(join(root, "src/routes/middleware/shop-audit.middleware.ts"), "utf8"),
  ).toContain('defineMiddleware("/shop/*", "shop.audit")');
  const headless = await run(root, ["add", "middleware", "shop.audit"]);
  expect(headless.output).toContain("shop.audit has no suggested path. Pass --path");
  const unknown = await run(root, ["add", "middleware", "analytics.trak"]);
  expect(unknown.code).toBe(1);
  expect(unknown.output).toContain(
    "RELKIT_MIDDLEWARE_UNKNOWN: No service owns the middleware analytics.trak, so nothing was written. Middleware that exist: analytics.verifySignature, shop.audit.",
  );
});

test("relkit remove service removes an import's folder, variables and its own mounts, and names what still refers to it", async () => {
  const root = await importApp({ moyasar: contract() }, ENTRIES, {
    "src/services/shop/functions/pay.function.ts":
      'export const pay = { dependencies: { functions: ["payments.charge"] } };\n',
    "src/routes/shop/route.ts":
      'export const routes = { GET: "shop.list", POST: "payments.charge" };\n',
    ".env.example": "LOG_LEVEL=info\n",
  });
  expect(
    (await run(root, ["add", "service", "payments", "--from", "@acme/moyasar", "--yes"])).code,
  ).toBe(0);
  const result = await run(root, ["remove", "service", "payments"]);
  expect(result.code, result.output).toBe(0);
  expect(existsSync(join(root, "src/services/payments"))).toBe(false);
  expect(
    existsSync(join(root, "src/routes/middleware/payments-verify-signature.middleware.ts")),
  ).toBe(false);
  expect(existsSync(join(root, "src/routes/payments/webhook/route.ts"))).toBe(false);
  expect(existsSync(join(root, "src/routes/shop/route.ts"))).toBe(true);
  expect(await readFile(join(root, ".env.example"), "utf8")).toBe("LOG_LEVEL=info\n");
  expect(result.output).toContain(
    "Still refers to payments:\n  src/routes/shop/route.ts\n  src/services/shop/functions/pay.function.ts",
  );
});

test("relkit remove service refuses a service that is not an import and changes nothing", async () => {
  const root = await importApp({ moyasar: contract() }, ENTRIES);
  const result = await run(root, ["remove", "service", "shop"]);
  expect(result.code).toBe(1);
  expect(result.output).toContain(
    "RELKIT_SERVICE_REMOVE_NOT_IMPORT: relkit remove service removes imported services only.",
  );
  expect(existsSync(join(root, "src/services/shop/service.ts"))).toBe(true);
});

/** An application that imported `payments`, before its removal. */
async function imported() {
  const root = await importApp({ moyasar: contract() }, ENTRIES);
  const added = await run(root, [
    "add",
    "service",
    "payments",
    "--from",
    "@acme/moyasar",
    ...FLAGS,
  ]);
  expect(added.code, added.output).toBe(0);

  return root;
}

test("a removal that stops half-way names what it removed", async () => {
  const root = await imported();
  await rm(join(root, ".env.example"), { force: true });
  await mkdir(join(root, ".env.example"));
  const result = await run(root, ["remove", "service", "payments"]);
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_FILE_KIND: The import payments was not removed.");
  expect(result.output).toContain("Done before the failure:");
  expect(existsSync(join(root, "src/services/payments/service.ts"))).toBe(true);
});

test("a removal without a readable contract warns that the variables stay", async () => {
  const root = await imported();
  await writeFile(join(root, "node_modules/@acme/moyasar/dist/contract.json"), "{");
  const result = await run(root, ["remove", "service", "payments"]);
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("Its variables stay in .env.example.");
  expect(result.output).toContain("RELKIT_SERVICE_CONTRACT_INVALID");
  expect(result.output).not.toContain("is not installed");
});

test("an unknown middleware names the contracts that could not be read", async () => {
  const root = await imported();
  await writeFile(join(root, "node_modules/@acme/moyasar/dist/contract.json"), "{");
  const result = await run(root, ["add", "middleware", "payments.verifySignature"]);
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_MIDDLEWARE_UNKNOWN");
  expect(result.output).toContain("contract.json is not valid JSON");
});
