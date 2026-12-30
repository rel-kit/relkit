/**
 * `relkit add service <name> --from <package>` (design D23, Labs) against a hand-written installed
 * package: the scenarios of the cli-scaffolding requirements "An installed export is imported by
 * one command" and "An import offers its suggested mounts", and the flags and errors around them.
 * The real package build, the type-check of the written file and the migration are proven in
 * `tests/integration/imported-service-add.test.ts`.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { diagnosticCode } from "../../packages/relkit/src/diagnostics/codes/index.ts";
import { IMPORT_COMMAND_CODES } from "../../packages/cli/src/imports/import-codes.ts";
import {
  isImportInvocation,
  isMiddlewareMount,
  normalizeImportArgv,
} from "../../packages/cli/src/imports/import-argv.ts";
import { contract, importApp, run } from "./add-import-fixture.ts";

const FROM = ["add", "service", "payments", "--from", "@acme/moyasar"];

test("a first import asks for the cache and the storage entry, writes service.ts and the variables", async () => {
  const root = await importApp({ moyasar: contract() });
  // cache, storage, mount the middleware (no), write the routes (no)
  const result = await run(root, FROM, ["fast", "uploads", false, false]);
  expect(result.code, result.output).toBe(0);
  expect(result.asked.slice(0, 2)).toEqual([
    {
      kind: "select",
      message: "Which cache entry should payments use?",
      choices: ["fast", "shared", "slow"],
    },
    {
      kind: "select",
      message: "Which storage entry should payments use?",
      choices: ["archive", "uploads"],
    },
  ]);
  const source = await readFile(join(root, "src/services/payments/service.ts"), "utf8");
  expect(source).toContain('import { moyasar } from "@acme/moyasar";');
  expect(source).toContain("export const payments = importService(moyasar, {");
  expect(source).toContain('  cache: "fast",\n  bucket: "uploads",');
  expect(await readFile(join(root, ".env.example"), "utf8")).toBe(
    "MOYASAR_SECRET_KEY=\nMOYASAR_REGION=sa\n",
  );
  expect(result.output).toContain("Imported moyasar from @acme/moyasar 1.2.0 as payments.");
  expect(result.output).toContain(
    "Next: Write the getCustomer hook in src/services/payments/service.ts.",
  );
  expect(result.output).toContain("Next: Set MOYASAR_SECRET_KEY in .env.");
  // The provenance warning never blocks: the registry here cannot be reached.
  expect(result.output).toContain("The provenance of @acme/moyasar@1.2.0 could not be checked");
});

test("a required hook gets a typed stub whose handler throws until it is written", async () => {
  const root = await importApp({ moyasar: contract() });
  const result = await run(root, [...FROM, "--cache", "fast", "--storage", "uploads"]);
  expect(result.code, result.output).toBe(0);
  const source = await readFile(join(root, "src/services/payments/service.ts"), "utf8");
  expect(source).toContain(`  hooks: {
    // Required. Returns the customer to charge for an order. Typed from the export's contract.
    getCustomer: {
      handler: async (_input) => {
        throw new Error("Write the getCustomer hook in src/services/payments/service.ts.");
      },
    },
  },`);
  // A hook with a default is not stubbed.
  expect(source).not.toContain("describe");
});

test("a headless run that cannot choose writes nothing and lists the entries that fit", async () => {
  const root = await importApp({ moyasar: contract() });
  const result = await run(root, [...FROM, "--storage", "uploads"]);
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED");
  expect(result.output).toContain("several fit: fast, shared, slow. Pass --cache <entry>.");
  expect(existsSync(join(root, "src/services/payments"))).toBe(false);
  expect(existsSync(join(root, ".env.example"))).toBe(false);
});

test("one entry, or default among several, fits without writing a key", async () => {
  const entries = `  cache: { default: redis(), slow: redis() },\n  storage: { uploads: s3() },`;
  const root = await importApp({ moyasar: contract() }, entries);
  const result = await run(root, FROM);
  expect(result.code, result.output).toBe(0);
  const source = await readFile(join(root, "src/services/payments/service.ts"), "utf8");
  expect(source).not.toContain("cache:");
  expect(source).not.toContain("bucket:");
});

test("no entry for a requirement fails with the contract's message", async () => {
  const messages = { cache: "moyasar needs a cache provider. Add one to relkit.config.ts." };
  const root = await importApp(
    { moyasar: contract("moyasar", { messages }) },
    "  storage: { uploads: s3() },",
  );
  const result = await run(root, FROM);
  expect(result.code).toBe(1);
  expect(result.output).toContain(
    "RELKIT_SERVICE_IMPORT_REQUIREMENT: moyasar needs a cache provider.",
  );
});

test("a flag naming an entry that does not fit is a usage error", async () => {
  const root = await importApp({ moyasar: contract() });
  const result = await run(root, [...FROM, "--cache", "uploads", "--storage", "uploads"]);
  expect(result.code).toBe(2);
  expect(result.output).toContain(
    "RELKIT_ADD_USAGE: --cache uploads is not a cache entry that payments can use.",
  );
});

test("a required prop is asked for, given with --prop, or fails headless", async () => {
  const props = {
    type: "object",
    properties: {
      callbackUrl: { type: "string" },
      retries: { type: "number" },
      live: { type: "boolean" },
    },
    required: ["callbackUrl"],
  };
  const root = await importApp({ moyasar: contract("moyasar", { props }) });
  const flags = [...FROM, "--cache", "fast", "--storage", "uploads"];
  const missing = await run(root, flags);
  expect(missing.code).toBe(1);
  expect(missing.output).toContain("needs the props callbackUrl. Pass --prop callbackUrl=<value>.");
  const given = await run(root, [
    ...flags,
    "--prop",
    "callbackUrl=https://shop.test/cb",
    "--prop",
    "retries=3",
    "--prop",
    "live=true",
  ]);
  expect(given.code, given.output).toBe(0);
  const source = await readFile(join(root, "src/services/payments/service.ts"), "utf8");
  expect(source).toContain(
    '    callbackUrl: "https://shop.test/cb",\n    retries: 3,\n    live: true,',
  );
  const unknown = await run(await importApp({ moyasar: contract("moyasar", { props }) }), [
    ...flags,
    "--prop",
    "region=eu",
  ]);
  expect(unknown.output).toContain("RELKIT_ADD_USAGE: moyasar takes no prop region.");
  const asked = await importApp({ moyasar: contract("moyasar", { props }) });
  const answered = await run(asked, flags, ["https://asked.test/cb", false, false]);
  expect(answered.asked[0]).toEqual({
    kind: "text",
    message: "Value of the prop callbackUrl for payments",
  });
  expect(await readFile(join(asked, "src/services/payments/service.ts"), "utf8")).toContain(
    'callbackUrl: "https://asked.test/cb"',
  );
});

test("a package that is not installed writes nothing and gives the install command", async () => {
  const root = await importApp(undefined);
  const result = await run(root, FROM);
  expect(result.code).toBe(1);
  expect(result.output).toContain(
    "RELKIT_SERVICE_IMPORT_NOT_INSTALLED: @acme/moyasar is not installed, so nothing was written.\n  next: Install it, then run the import again:\n    pnpm add @acme/moyasar",
  );
  expect(existsSync(join(root, "src/services/payments"))).toBe(false);
});

test("a package with two exports: --export picks one, a terminal asks, headless fails listing both", async () => {
  const contracts = { moyasar: contract(), plans: contract("plans") };
  const headless = await run(await importApp(contracts), [
    ...FROM,
    "--cache",
    "fast",
    "--storage",
    "uploads",
  ]);
  expect(headless.code).toBe(1);
  expect(headless.output).toContain(
    "@acme/moyasar exports several services: moyasar, plans. Pass --export <service>",
  );
  const picked = await importApp(contracts);
  const flagged = await run(picked, [
    ...FROM,
    "--export",
    "plans",
    "--cache",
    "fast",
    "--storage",
    "uploads",
  ]);
  expect(flagged.code, flagged.output).toBe(0);
  expect(await readFile(join(picked, "src/services/payments/service.ts"), "utf8")).toContain(
    "importService(plans, {",
  );
  const asked = await importApp(contracts);
  const answered = await run(
    asked,
    [...FROM, "--cache", "fast", "--storage", "uploads", "--no-middleware", "--no-routes"],
    ["plans"],
  );
  expect(answered.asked).toEqual([
    {
      kind: "select",
      message: "Which export of @acme/moyasar should payments import?",
      choices: ["moyasar", "plans"],
    },
  ]);
  const unknown = await run(await importApp(contracts), [...FROM, "--export", "nope"]);
  expect(unknown.output).toContain(
    "@acme/moyasar exports no service nope. It exports: moyasar, plans.",
  );
});

test("an existing folder is never overwritten", async () => {
  const root = await importApp({ moyasar: contract() });
  await mkdir(join(root, "src/services/payments"), { recursive: true });
  const result = await run(root, [...FROM, "--cache", "fast", "--storage", "uploads"]);
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_ADD_COLLISION: src/services/payments already exists");
});

test("bad flag combinations are usage errors", async () => {
  const root = await importApp({ moyasar: contract() });
  for (const [args, message] of [
    [[...FROM, "--full"], "--full cannot be combined with --from."],
    [["add", "service", "payments", "--from="], "--from takes a package name"],
    [[...FROM, "--routes", "pay"], 'Unexpected positional argument: "pay"'],
    [[...FROM, "--routes", "/pay", "--no-routes"], "--routes and --no-routes are exclusive."],
    [
      [...FROM, "--middleware", "x", "--no-middleware"],
      "--middleware and --no-middleware are exclusive.",
    ],
    [[...FROM, "--prop", "novalue"], "--prop takes key=value"],
    [["add", "service", "--from", "@acme/moyasar"], "Name the service folder"],
    [["add", "service", "Payments", "--from", "@acme/moyasar"], "kebab-case"],
    [[...FROM, "--all"], "--all imports each export into a folder named after it"],
    [["add", "service", "payments", "--update"], "--update imports a package's export"],
  ] as const) {
    const result = await run(root, args);
    expect(result.code, result.output).toBe(2);
    expect(result.output).toContain(message);
  }
});

test("relkit add service --export without --from still creates an exported service", async () => {
  // The flag's two meanings (D23): its existing tests run unedited in add-export-acceptance.
  const root = await importApp({ moyasar: contract() });
  await writeFile(join(root, "src/index.ts"), "");
  const result = await run(root, ["add", "service", "reports", "--export", "--no-install"]);
  expect(result.output).not.toContain("RELKIT_CLI_USAGE");
  // The scaffold plans the export; this app has no linked relkit for the check that follows.
  expect(result.output).toContain("Create:\n  src/services/reports/export.ts");
});

test("every code the import commands raise is in the catalog", () => {
  for (const code of Object.values(IMPORT_COMMAND_CODES))
    expect(diagnosticCode(code)?.code).toBe(code);
});

test("--export takes a value only with --from, and --routes takes a prefix only when one follows", () => {
  expect(normalizeImportArgv(["add", "service", "x", "--export", "--no-install"])).toEqual([
    "add",
    "service",
    "x",
    "--export=",
    "--no-install",
  ]);
  expect(normalizeImportArgv(["add", "service", "x", "--from", "p", "--export", "plans"])).toEqual([
    "add",
    "service",
    "x",
    "--from",
    "p",
    "--export",
    "plans",
  ]);
  expect(normalizeImportArgv(["add", "service", "x", "--from", "p", "--routes", "--yes"])).toEqual([
    "add",
    "service",
    "x",
    "--from",
    "p",
    "--routes=",
    "--yes",
  ]);
  expect(normalizeImportArgv(["add", "service", "x", "--from", "p", "--routes", "/pay"])).toEqual([
    "add",
    "service",
    "x",
    "--from",
    "p",
    "--routes",
    "/pay",
  ]);
  expect(normalizeImportArgv(["create", "x", "--export"])).toEqual(["create", "x", "--export"]);
  expect(isImportInvocation(["service", "x", "--from", "p"])).toBe(true);
  expect(isImportInvocation(["service", "x", "--export"])).toBe(false);
  expect(isMiddlewareMount(["middleware", "payments.verifySignature"])).toBe(true);
  expect(isMiddlewareMount(["middleware", "audit"])).toBe(false);
});
