/**
 * The graph node of an imported service (design D26, task 7.10): its package, version and export,
 * the entry bound to each requirement, its variables by name, its hooks and its props, as the
 * Inspector shows them. The Inspector's bridge passes the facts and a mount's owned middleware on.
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectNode } from "../../packages/relkit/src/inspector-api/graph-utils.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

type Node = Readonly<Record<string, unknown>>;

/** Rewrites a file of a project copy. */
async function edit(root: string, path: string, change: (text: string) => string): Promise<void> {
  const file = join(root, path);
  await writeFile(file, change(await readFile(file, "utf8")));
}

/** Prepares a project and returns its graph's nodes. */
async function graphOf(root: string): Promise<readonly Node[]> {
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const graph = JSON.parse(
    await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8"),
  ) as { readonly nodes: readonly Node[] };
  return graph.nodes;
}

/** Gives the package a bucket, so its contract needs storage. */
async function withBucket(root: string): Promise<void> {
  const folder = join(root, "src/services/moyasar/buckets");
  await mkdir(folder, { recursive: true });
  await writeFile(
    join(folder, "receipts.bucket.ts"),
    [
      "/** Keeps receipts. */",
      'import { defineBucket } from "relkit/buckets";',
      "",
      'export const receipts = defineBucket({ visibility: "private" });',
      "",
    ].join("\n"),
  );
  await edit(root, "relkit.config.ts", (text) =>
    text
      .replace("cache: {", "storage: { default: s3() },\n  cache: {")
      .replace("import { redis }", 'import { s3 } from "@relkit/s3";\nimport { redis }'),
  );
}

test("an import's service node carries its package, bindings, variables, hooks and props", async () => {
  const root = await importingApp(await builtPackage("import-package", withBucket));
  await edit(root, "relkit.config.ts", (text) =>
    text
      .replace(
        "cache: { default: redis() }",
        "cache: { requests: redis() }, storage: { receipts: s3() }",
      )
      .replace("import { redis }", 'import { s3 } from "@relkit/s3";\nimport { redis }'),
  );
  // The application leaves describe to the package's default.
  await edit(root, "src/services/payments/service.ts", (text) =>
    text.replace(/\n {4}\/\/ Writes Arabic lines[\s\S]*?next\(input\),\n {4}\},/u, ""),
  );
  const nodes = await graphOf(root);
  const payments = nodes.find((node) => node["kind"] === "service" && node["id"] === "payments");
  expect(payments?.["imported"]).toEqual({
    package: "@acme/moyasar",
    version: "1.2.0",
    export: "moyasar",
    bindings: [
      { kind: "cache", label: "default", entry: "requests" },
      { kind: "storage", label: "default", entry: "receipts" },
    ],
    variables: ["MOYASAR_SECRET_KEY"],
    hooks: [
      { word: "describe", required: false, implemented: false },
      { word: "getCustomer", required: true, implemented: true },
    ],
    props: { currency: "SAR", callbackUrl: "https://shop.example.com/callback" },
  });
  // The application's own service has none.
  expect(nodes.find((node) => node["id"] === "shop")).not.toHaveProperty("imported");
  // The Inspector's bridge keeps the facts.
  expect((projectNode(payments) as Node)["imported"]).toEqual(payments?.["imported"]);
  // The import's own middleware is in the graph without a path: nothing mounts it.
  const middleware = nodes.find((node) => node["id"] === "payments.verifySignature");
  expect(middleware).toMatchObject({ kind: "middleware", path: "" });
  expect(nodes.some((node) => node["target"] === "payments.verifySignature")).toBe(false);
}, 240_000);

test("an import's database is bound to the application's database service", async () => {
  const root = await importingApp(await builtPackage("entities-package"), "import-entities-app");
  const nodes = await graphOf(root);
  const payments = nodes.find((node) => node["kind"] === "service" && node["id"] === "payments");
  const imported = payments?.["imported"] as { readonly bindings: readonly Node[] } | undefined;
  expect(imported?.bindings).toContainEqual(
    expect.objectContaining({ kind: "database", entry: "database" }),
  );
}, 240_000);
