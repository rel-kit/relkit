/**
 * `relkit service diff <name> --to <version>` (design D28): it reads the version's contract from the
 * project's registry without installing it, lists what to act on apart from other removals and
 * additions, names the application's functions that use a removed member, exits 0 and writes
 * nothing. An unknown version prints the registry's answer and exits non-zero. Each case runs in an
 * application (an import's folder) and in the package (an exported service).
 */
import { expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  application,
  cli,
  files,
  packageProject,
  project,
  registryUrl,
  useRegistry,
} from "./service-registry-fixture.ts";

useRegistry();

const kinds = [
  ["an application", application, "payments"],
  ["a package", packageProject, "moyasar"],
] as const;

for (const [where, make, name] of kinds) {
  test(`in ${where}, a new required variable is listed to act on and no file changes`, async () => {
    const root = await make();
    const before = await files(root);
    const result = await cli(root, "service", "diff", name, "--to", "1.6.0");
    expect(result.code, result.output).toBe(0);
    expect(result.output).toContain(`${name}: @acme/moyasar 1.5.0 → 1.6.0`);
    const [actOn, removed] = result.output.split("\nRemoved\n");
    expect(actOn).toContain("Act on\n  variable MOYASAR_REGION (new, required)");
    expect(removed).not.toContain("MOYASAR_REGION");
    expect(await files(root)).toEqual(before);
  });

  test(`in ${where}, an unknown version prints the registry's answer and exits non-zero`, async () => {
    const root = await make();
    const result = await cli(root, "service", "diff", name, "--to", "9.9.9");
    expect(result.code).toBe(1);
    expect(result.output).toContain("RELKIT_SERVICE_REGISTRY_NOT_FOUND");
    expect(result.output).toContain(
      `${registryUrl()} has no version 9.9.9 of @acme/moyasar. It has: 1.5.0, 1.6.0, 2.0.0, 1.7.0 (latest 2.0.0).`,
    );
  });
}

test("in an application, a removed function its code lists is acted on and names that function", async () => {
  const root = await application();
  const result = await cli(root, "service", "diff", "payments", "--to", "2.0.0");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toBe(
    [
      "payments: @acme/moyasar 1.5.0 → 2.0.0",
      "",
      "Act on",
      "  function refund (removed), used by orders.refundOrder",
      "",
      "Removed",
      "  nothing",
      "",
      "Added",
      "  nothing",
    ].join("\n"),
  );
});

test("in a package, a removed function is listed under Removed", async () => {
  const result = await cli(await packageProject(), "service", "diff", "moyasar", "--to", "2.0.0");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("Act on\n  nothing\n\nRemoved\n  function refund\n");
});

test("without a graph, a removed function is listed under Removed with a note to run the check", async () => {
  const root = await application();
  await rm(join(root, ".relkit/generated/application.graph.json"));
  const result = await cli(root, "service", "diff", "payments", "--to", "2.0.0");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("Removed\n  function refund\n");
  expect(result.output).toContain("Run relkit check to see which of your functions");
});

test("--json prints the groups", async () => {
  const root = await application();
  const result = await cli(root, "--json", "service", "diff", "payments", "--to", "2.0.0");
  expect(result.code, result.output).toBe(0);
  expect(JSON.parse(result.output)).toEqual({
    ok: true,
    service: "payments",
    package: "@acme/moyasar",
    from: "1.5.0",
    to: "2.0.0",
    actOn: [{ kind: "function", name: "refund", note: "removed", usedBy: ["orders.refundOrder"] }],
    removed: [],
    added: [],
  });
});

test("the same version prints that nothing changed", async () => {
  const result = await cli(await application(), "service", "diff", "payments", "--to", "1.5.0");
  expect(result.code).toBe(0);
  expect(result.output).toContain("Nothing changed.");
});

test("a version without a contract fails with RELKIT_SERVICE_REGISTRY_CONTRACT", async () => {
  const result = await cli(await application(), "service", "diff", "payments", "--to", "1.7.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain(
    "RELKIT_SERVICE_REGISTRY_CONTRACT: @acme/moyasar@1.7.0 has no dist/contract.json",
  );
});

test("an unreachable registry fails with RELKIT_SERVICE_REGISTRY_UNREACHABLE", async () => {
  const root = await application({ ".npmrc": "registry=http://127.0.0.1:1/\n" });
  const result = await cli(root, "service", "diff", "payments", "--to", "1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain(
    "RELKIT_SERVICE_REGISTRY_UNREACHABLE: Could not reach http://127.0.0.1:1/",
  );
});

test("a name that is neither an import nor an exported service fails with RELKIT_SERVICE_UNKNOWN", async () => {
  const result = await cli(await application(), "service", "diff", "orders", "--to", "1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_UNKNOWN: orders is not an imported service");
});

test("an import whose package is not installed fails with RELKIT_SERVICE_UNKNOWN", async () => {
  const root = await project({
    "src/services/payments/service.ts":
      'import { moyasar } from "@acme/moyasar";\nexport const payments = importService(moyasar);\n',
  });
  const result = await cli(root, "service", "diff", "payments", "--to", "1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("imports @acme/moyasar, which is not installed.");
});

test("a package not built yet fails with RELKIT_SERVICE_UNKNOWN and says to build", async () => {
  const root = await project({ "src/services/moyasar/export.ts": "export default {};\n" });
  const result = await cli(root, "service", "diff", "moyasar", "--to", "1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_UNKNOWN: moyasar has no contract yet.");
});

test("a missing --to is a usage failure", async () => {
  const result = await cli(await application(), "service", "diff", "payments");
  expect(result.code).toBe(2);
  expect(result.output).toContain("RELKIT_SERVICE_USAGE: Usage: relkit service diff <name>");
});

test("a contract that cannot be read is not a missing package", async () => {
  const root = await project({
    "src/services/payments/service.ts":
      'import { moyasar } from "@acme/moyasar";\nexport const payments = importService(moyasar);\n',
    "node_modules/@acme/moyasar/package.json": '{ "name": "@acme/moyasar", "version": "1.5.0" }',
    "node_modules/@acme/moyasar/dist/contract.json": "{",
  });
  const result = await cli(root, "service", "diff", "payments", "--to", "1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_CONTRACT_INVALID");
  expect(result.output).toContain("dist/contract.json is not valid JSON");
});

test("a graph that cannot be read is not a missing one", async () => {
  const root = await application({ ".relkit/generated/application.graph.json": "{" });
  const result = await cli(root, "service", "diff", "payments", "--to", "1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_GRAPH_INVALID");
  expect(result.output).toContain("relkit check");
});
