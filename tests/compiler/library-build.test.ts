/**
 * `relkit build` of a package with an exported service (design D3, D16, D20): it builds a library in
 * `dist/` with declarations and the contract, prints the summary, writes identical bytes on a second
 * build, ships no variable value or development value, writes nothing beside `dist/` and the contract,
 * and fails with `RELKIT_SERVICE_EXPORT_PEER`
 * without `relkit` in `peerDependencies`. An application with no `export.ts` builds as before.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { build, project, TSCONFIG } from "./library-build-fixture.ts";

registerCommandCleanup();

/** Every file under a directory, by relative path. */
async function tree(directory: string): Promise<Record<string, string>> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files: Record<string, string> = {};
  for (const entry of entries
    .filter((item) => item.isFile())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(entry.parentPath, entry.name);
    files[path.slice(directory.length + 1)] = await readFile(path, "utf8");
  }
  return files;
}

/** Imports the built entry in a fresh runtime and prints its export names and the contract's service. */
async function importEntry(root: string, command: string) {
  const entry = pathToFileURL(join(root, "dist/index.js")).href;
  const script = `const m = await import(${JSON.stringify(entry)}); const { exportContractOf } = await import("relkit/services"); console.log(JSON.stringify(Object.keys(m).map((k) => [k, exportContractOf(m[k])?.service])));`;
  const child = Bun.spawn([command, "--input-type=module", "-e", script], {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  expect(await child.exited, err).toBe(0);
  return JSON.parse(out) as unknown;
}

/** An importer's file that reads the contract from the built declaration (design D10). */
const CONSUMER = `import type { RequirementsOf } from "relkit/services";
import { moyasar } from "./dist/index.js";

type Required = RequirementsOf<typeof moyasar>;
export const message: Required["messages"]["cache"] =
  "moyasar needs a cache provider. Add one to relkit.config.ts.";
// @ts-expect-error The message is a literal type.
export const other: Required["messages"]["cache"] = "Add a cache.";
export const kind: Required["requirements"][number]["kind"] = "cache";
// @ts-expect-error Only the drivers the contract lists.
export const driver: Required["drivers"][number] = "oracle";
export const hook: Required["hooks"]["findRefund"]["required"] = true;
`;

/** Type-checks the consumer against the built `dist/` with the workspace compiler. */
async function typecheckConsumer(root: string) {
  await writeFile(join(root, "consumer.ts"), CONSUMER);
  await writeFile(
    join(root, "tsconfig.consumer.json"),
    JSON.stringify({ ...TSCONFIG, include: ["consumer.ts"] }),
  );
  const compiler = join(import.meta.dir, "../../node_modules/typescript/bin/tsc");
  const child = Bun.spawn(
    [process.execPath, compiler, "-p", "tsconfig.consumer.json", "--pretty", "false"],
    {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  await child.exited;
  return `${out}${err}`.trim();
}

test("a package builds a library with its contract, twice to the same bytes", async () => {
  const root = await project("exported-service-library");
  const first = await build(root);
  expect(first.code, first.output).toBe(0);
  const contract = await readFile(join(root, ".relkit/generated/contract.json"), "utf8");
  const expected = await readFile(
    join(import.meta.dir, "fixtures/exported-service-library.contract.json"),
    "utf8",
  );
  expect(JSON.parse(contract)).toEqual(
    JSON.parse(expected.replace("RELKIT_VERSION", RELKIT_VERSION)),
  );
  const dist = await tree(join(root, "dist"));
  expect(Object.keys(dist).sort()).toEqual(EXPECTED_FILES);
  expect(dist["contract.json"]).toBe(contract);
  expect(dist["services/moyasar/export.js"]).toContain(
    JSON.stringify(JSON.parse(contract).moyasar),
  );
  expect(dist["services/moyasar/export.d.ts"]).toContain(
    'import("relkit/services").ExportedService<{',
  );
  for (const text of [contract, ...Object.values(dist)])
    for (const secret of ["sk_dev_only", "dev-only.example", "dev-refund", "sandbox: true"])
      expect(text).not.toContain(secret);
  expect(first.output).toContain(SUMMARY);
  for (const stray of ["relkit.config.js", "relkit.config.d.ts", ".relkit/library"])
    expect(existsSync(join(root, stray)), stray).toBe(false);
  const second = await build(root);
  expect(second.code, second.output).toBe(0);
  expect(await tree(join(root, "dist"))).toEqual(dist);
  expect(await readFile(join(root, ".relkit/generated/contract.json"), "utf8")).toBe(contract);
  expect(await typecheckConsumer(root)).toBe("");
  expect(await importEntry(root, "node")).toEqual([["moyasar", "moyasar"]]);
  expect(await importEntry(root, process.execPath)).toEqual([["moyasar", "moyasar"]]);
}, 180_000);

test("a package without relkit as a peer dependency does not build", async () => {
  const root = await project("exported-service-library", false);
  const result = await build(root);
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_EXPORT_PEER");
  expect(existsSync(join(root, "dist"))).toBe(false);
}, 180_000);

test("an application with no export.ts builds as before", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "tsconfig.json"), JSON.stringify(TSCONFIG));
  const first = await build(root);
  expect(first.code, first.output).toBe(0);
  expect(first.output.trim().split("\n").at(-1)).toBe(`Built ${join(root, ".relkit/build")}`);
  expect(first.output).not.toContain("Exported");
  expect(existsSync(join(root, "dist"))).toBe(false);
  expect(existsSync(join(root, ".relkit/generated/contract.json"))).toBe(false);
  const second = await build(root);
  expect(second.code, second.output).toBe(0);
  expect(second.output.trim().split("\n").at(-1)).toBe("Build is up to date");
}, 180_000);

const RELKIT_VERSION = (
  JSON.parse(
    await readFile(join(import.meta.dir, "../../packages/relkit/package.json"), "utf8"),
  ) as { readonly version: string }
).version;

const EXPECTED_FILES = [
  "contract.json",
  "index.d.ts",
  "index.js",
  ...[
    "cache/rates.cache",
    "export",
    "functions/create-payment.function",
    "functions/refund.function",
    "hooks/find-refund.hook",
    "hooks/get-customer.hook",
    "hooks/receipt-note.hook",
    "middleware/track.middleware",
    "props",
    "service",
  ].flatMap((file) => [`services/moyasar/${file}.d.ts`, `services/moyasar/${file}.js`]),
].sort();

const SUMMARY = `Exported moyasar: Takes card payments.
  Public:     moyasar.createPayment, moyasar.refund
  Requires:   cache
  Drivers:    sqlite, postgres, mysql, mongo
  Env:        MOYASAR_MODE (literal), MOYASAR_SECRET_KEY (secret-string)
  Props:      currency, sandbox
  Hooks:      findRefund (required), getCustomer (required), receiptNote
  Entities:   none
  Middleware: moyasar.track
  Mounts:     middleware moyasar.track at *, POST / -> moyasar.createPayment
Not suggested: src/routes/moyasar/ledger/route.ts: it names ledger.record, which no exported service has
Not suggested: src/routes/moyasar/refunds/route.ts: a raw handler route has no function to name
Built `;
