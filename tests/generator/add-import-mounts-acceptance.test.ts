/**
 * The suggested mounts of `relkit add service --from` (design D16 and D23, Labs): the scenarios of
 * the cli-scaffolding requirement "An import offers its suggested mounts", against a hand-written
 * installed package. Each accepted mount is an ordinary file under `src/routes`; a headless run
 * mounts only what a flag asks for; no file is overwritten.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { contract, importApp, run } from "./add-import-fixture.ts";

const ENTRIES = `  cache: { default: redis() },\n  storage: { default: s3() },`;
const FROM = ["add", "service", "payments", "--from", "@acme/moyasar"];
const MIDDLEWARE = "src/routes/middleware/payments-verify-signature.middleware.ts";

test("a suggested middleware accepted at its default path is mounted by name", async () => {
  const root = await importApp(
    {
      moyasar: contract("moyasar", {
        mounts: [{ kind: "middleware", target: "moyasar.track", path: "*" }],
        middleware: ["moyasar.track"],
      }),
    },
    ENTRIES,
  );
  const result = await run(
    root,
    ["add", "service", "analytics", "--from", "@acme/moyasar"],
    [true, ""],
  );
  expect(result.code, result.output).toBe(0);
  expect(result.asked).toEqual([
    { kind: "confirm", message: "Mount the middleware analytics.track?" },
    { kind: "text", message: "Path to mount analytics.track at" },
  ]);
  expect(
    await readFile(join(root, "src/routes/middleware/analytics-track.middleware.ts"), "utf8"),
  ).toContain('export const analyticsTrack = defineMiddleware("*", "analytics.track");');
});

test("suggested routes under another prefix name the import's function", async () => {
  const root = await importApp({ moyasar: contract() }, ENTRIES);
  // routes: yes, under /pay; middleware: no
  const result = await run(root, FROM, [true, "/pay", false]);
  expect(result.code, result.output).toBe(0);
  expect(result.asked[1]).toEqual({ kind: "text", message: "Prefix of the routes" });
  expect(await readFile(join(root, "src/routes/pay/webhook/route.ts"), "utf8")).toContain(
    'POST: "payments.handleWebhook",',
  );
  expect(existsSync(join(root, "src/routes/payments"))).toBe(false);
  expect(result.output).toContain("Not mounted: payments.verifySignature at *.");
});

test("a headless run mounts nothing unless told, and prints the flags that would", async () => {
  const root = await importApp({ moyasar: contract() }, ENTRIES);
  const result = await run(root, FROM);
  expect(result.code, result.output).toBe(0);
  expect(existsSync(join(root, "src/routes"))).toBe(false);
  expect(result.output).toContain(
    "Not mounted: payments.verifySignature at *. Mount it with --middleware verifySignature[=<path>] or relkit add middleware payments.verifySignature.",
  );
  expect(result.output).toContain(
    "Not served: POST /webhook -> payments.handleWebhook. Write them with --routes [/<prefix>].",
  );
});

test("--yes mounts every suggestion at its default; flags pick paths and prefixes", async () => {
  const options = { auth: "required", maxBodyBytes: 1024 };
  const mounts = [
    { kind: "middleware" as const, target: "moyasar.verifySignature", path: "*" },
    {
      kind: "route" as const,
      target: "moyasar.handleWebhook",
      method: "POST",
      path: "/webhook",
      options,
    },
    { kind: "route" as const, target: "moyasar.charge", method: "GET", path: "/:id", options: {} },
  ];
  const yes = await importApp({ moyasar: contract("moyasar", { mounts }) }, ENTRIES);
  expect((await run(yes, [...FROM, "--yes"])).code).toBe(0);
  expect(await readFile(join(yes, MIDDLEWARE), "utf8")).toContain(
    'defineMiddleware("*", "payments.verifySignature")',
  );
  expect(await readFile(join(yes, "src/routes/payments/webhook/route.ts"), "utf8")).toContain(
    'POST: { target: "payments.handleWebhook", auth: "required", maxBodyBytes: 1024 },',
  );
  expect(await readFile(join(yes, "src/routes/payments/[id]/route.ts"), "utf8")).toContain(
    'GET: "payments.charge",',
  );
  const flagged = await importApp({ moyasar: contract("moyasar", { mounts }) }, ENTRIES);
  const result = await run(flagged, [
    ...FROM,
    "--middleware",
    "verifySignature=/api/*",
    "--routes",
  ]);
  expect(result.code, result.output).toBe(0);
  expect(await readFile(join(flagged, MIDDLEWARE), "utf8")).toContain(
    'defineMiddleware("/api/*", "payments.verifySignature")',
  );
  expect(existsSync(join(flagged, "src/routes/payments/webhook/route.ts"))).toBe(true);
  const none = await importApp({ moyasar: contract("moyasar", { mounts }) }, ENTRIES);
  expect((await run(none, [...FROM, "--no-middleware", "--no-routes"], [])).code).toBe(0);
  expect(existsSync(join(none, "src/routes"))).toBe(false);
  const unknown = await run(none, [
    "add",
    "service",
    "other",
    "--from",
    "@acme/moyasar",
    "--middleware",
    "nope",
  ]);
  expect(unknown.output).toContain(
    "--middleware nope: moyasar owns no such middleware. It owns: verifySignature.",
  );
});

test("a mount that would overwrite fails headless before writing, naming the flag", async () => {
  const existing = { "src/routes/payments/webhook/route.ts": 'export const routes = "mine";\n' };
  const root = await importApp({ moyasar: contract() }, ENTRIES, existing);
  const result = await run(root, [...FROM, "--routes"]);
  expect(result.code).toBe(1);
  expect(result.output).toContain(
    "RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT: src/routes/payments/webhook/route.ts already exists",
  );
  expect(result.output).toContain("Pass --routes /<prefix> with another prefix, or --no-routes.");
  expect(existsSync(join(root, "src/services/payments"))).toBe(false);
  expect(await readFile(join(root, "src/routes/payments/webhook/route.ts"), "utf8")).toBe(
    'export const routes = "mine";\n',
  );
  await mkdir(join(root, "src/routes/middleware"), { recursive: true });
  await writeFile(join(root, MIDDLEWARE), "// mine\n");
  const middleware = await run(root, [...FROM, "--middleware", "verifySignature", "--no-routes"]);
  expect(middleware.output).toContain(
    `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT: ${MIDDLEWARE} already exists`,
  );
  expect(middleware.output).toContain("Pass --no-middleware");
});

test("a mount that would overwrite asks for another prefix at a terminal", async () => {
  const existing = { "src/routes/payments/webhook/route.ts": 'export const routes = "mine";\n' };
  const root = await importApp({ moyasar: contract() }, ENTRIES, existing);
  const result = await run(root, [...FROM, "--no-middleware"], [true, "", "/billing"]);
  expect(result.code, result.output).toBe(0);
  expect(result.asked.at(-1)).toEqual({
    kind: "text",
    message: "src/routes/payments/webhook/route.ts exists. Another prefix for the routes",
  });
  expect(await readdir(join(root, "src/routes/billing/webhook"))).toEqual(["route.ts"]);
  expect(await readFile(join(root, "src/routes/payments/webhook/route.ts"), "utf8")).toBe(
    'export const routes = "mine";\n',
  );
});

test("a suggested middleware under the package's own route path moves with the route prefix", async () => {
  const mounts = [
    { kind: "middleware" as const, target: "moyasar.verifySignature", path: "/moyasar/webhook" },
    {
      kind: "route" as const,
      target: "moyasar.handleWebhook",
      method: "POST",
      path: "/webhook",
      options: {},
    },
  ];
  const yes = await importApp({ moyasar: contract("moyasar", { mounts }) }, ENTRIES);
  expect((await run(yes, [...FROM, "--yes"])).code).toBe(0);
  expect(await readFile(join(yes, MIDDLEWARE), "utf8")).toContain(
    'defineMiddleware("/payments/webhook", "payments.verifySignature")',
  );
  const prefixed = await importApp({ moyasar: contract("moyasar", { mounts }) }, ENTRIES);
  expect((await run(prefixed, [...FROM, "--yes", "--routes", "/pay"])).code).toBe(0);
  expect(await readFile(join(prefixed, MIDDLEWARE), "utf8")).toContain(
    'defineMiddleware("/pay/webhook", "payments.verifySignature")',
  );
  expect(existsSync(join(prefixed, "src/routes/pay/webhook/route.ts"))).toBe(true);
});

test("at a terminal, a suggested middleware follows the prefix the routes were given", async () => {
  const mounts = [
    { kind: "middleware" as const, target: "moyasar.verifySignature", path: "/moyasar/webhook" },
    {
      kind: "route" as const,
      target: "moyasar.handleWebhook",
      method: "POST",
      path: "/webhook",
      options: {},
    },
  ];
  const root = await importApp({ moyasar: contract("moyasar", { mounts }) }, ENTRIES);
  // routes: yes, under /pay; middleware: yes, at the path offered
  const result = await run(root, FROM, [true, "/pay", true, ""]);
  expect(result.code, result.output).toBe(0);
  expect(await readFile(join(root, MIDDLEWARE), "utf8")).toContain(
    'defineMiddleware("/pay/webhook", "payments.verifySignature")',
  );
});
