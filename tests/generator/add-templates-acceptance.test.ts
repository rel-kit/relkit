/** Verifies `relkit add email` and `relkit add pdf` through the public plan and apply API. */
import { expect } from "bun:test";
import { mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import { add, linkDependencies, project } from "./add-acceptance-fixture.js";
import {
  addedDiagnostics,
  registerAddCleanup,
  starterFiles,
  addTest as test,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

const engines = resolve(import.meta.dir, "../../packages/relkit/node_modules");

/** Links the engines and React's types, as an install of the added packages would. */
async function linkEngines(root: string): Promise<void> {
  await linkDependencies(root);
  for (const name of ["react", "react-dom", "react-email", "takumi-pdf", "@types/react"]) {
    await mkdir(join(root, "node_modules", name, ".."), { recursive: true });
    await symlink(join(engines, name), join(root, "node_modules", name)).catch(() => undefined);
  }
}

/** The check's warnings and errors; the outbox information line is neither. */
async function findings(root: string, starter: ReadonlySet<string>) {
  const { diagnostics } = await checkProject({ projectRoot: root });
  return addedDiagnostics(diagnostics, starter).filter(
    (diagnostic) => diagnostic.severity !== "info",
  );
}

/** Turns the copied app into a flat-layout one with `src/accounts` and `src/templates` services. */
async function flatProject(): Promise<string> {
  const root = await project("api");
  await rm(join(root, "src/services"), { recursive: true });
  await rm(join(root, "src/routes"), { recursive: true });
  for (const name of ["accounts", "templates"]) {
    await mkdir(join(root, "src", name), { recursive: true });
    await writeFile(
      join(root, "src", name, "service.ts"),
      `import { defineService } from "relkit/services";\n\nexport default defineService({ id: "${name}" });\n`,
    );
  }
  return root;
}

const read = (root: string, path: string) => readFile(join(root, path), "utf8");
const plan = (root: string, args: readonly string[]) =>
  planAdd(normalizeAddRequest([...args, "--project-root", root]));

test("the first email prepares the project and checks with no warning", async () => {
  const root = await project("api");
  const starter = starterFiles(root);
  const service = await read(root, "src/services/hello/service.ts");
  const result = await add(root, ["email", "Order Receipt", "--service", "hello"]);
  expect(result.createdFiles).toEqual([
    "src/services/hello/emails/order-receipt.email.ts",
    "src/templates/emails/order-receipt.tsx",
  ]);
  expect(result.updatedFiles).toEqual([".env.example", "package.json", "tsconfig.json"]);
  expect(result.notes?.[0]).toContain("local outbox");
  expect(await read(root, "src/services/hello/service.ts")).toBe(service);
  const template = await read(root, "src/templates/emails/order-receipt.tsx");
  expect(template).toContain('TemplateProps<"hello.orderReceipt">');
  expect(template).not.toContain("services");
  const manifest = JSON.parse(await read(root, "package.json"));
  expect(Object.keys(manifest.dependencies)).toEqual(
    expect.arrayContaining(["react", "react-dom", "react-email"]),
  );
  expect(manifest.devDependencies["@types/react"]).toBeDefined();
  expect(manifest.dependencies["takumi-pdf"]).toBeUndefined();
  const tsconfig = await read(root, "tsconfig.json");
  expect(tsconfig).toContain('"jsx": "react-jsx"');
  expect(tsconfig).toContain('"src/templates/**/*.tsx"');
  expect(tsconfig).toContain('".relkit/generated/template-checks.ts"');
  expect(tsconfig).not.toContain('"src/**/*.tsx"');
  expect(await read(root, ".env.example")).toContain("EMAIL_FROM=hello@example.com");
  await linkEngines(root);
  expect(await findings(root, starter)).toEqual([]);

  const second = await plan(root, ["email", "Welcome", "--service", "hello"]);
  expect(second.operations.map((operation) => operation.path)).toEqual([
    "src/services/hello/emails/welcome.email.ts",
    "src/templates/emails/welcome.tsx",
  ]);
  expect(second.dependencies).toEqual({});

  const pdf = await plan(root, ["pdf", "Invoice", "--service", "hello"]);
  expect(Object.keys(pdf.dependencies)).toEqual(["takumi-pdf"]);
  expect(pdf.operations.map((operation) => operation.path)).toEqual([
    "package.json",
    "src/services/hello/pdfs/invoice.pdf.ts",
    "src/templates/pdfs/invoice.tsx",
  ]);
}, 120_000);

test("a PDF passes the check, and a taken template name writes nothing", async () => {
  const root = await project("api");
  const starter = starterFiles(root);
  await add(root, ["pdf", "Invoice", "--service", "hello"]);
  await linkEngines(root);
  expect(await findings(root, starter)).toEqual([]);
  await expect(plan(root, ["pdf", "Invoice", "--service", "hello"])).rejects.toMatchObject({
    code: ADD_FAILURE_CODES.collision,
  });
  await add(root, ["service", "Billing"]);
  await expect(plan(root, ["pdf", "Invoice", "--service", "billing"])).rejects.toThrow(
    "--share-template",
  );
  const shared = await plan(root, ["pdf", "Invoice", "--service", "billing", "--share-template"]);
  expect(shared.operations.map((operation) => operation.path)).toEqual([
    "src/services/billing/pdfs/invoice.pdf.ts",
  ]);
  expect(shared.operations[0]?.content).toContain('template: "invoice"');
  const renamed = await plan(root, [
    "pdf",
    "Invoice",
    "--service",
    "billing",
    "--template",
    "bill",
  ]);
  expect(renamed.operations.map((operation) => operation.path)).toContain(
    "src/templates/pdfs/bill.tsx",
  );
}, 120_000);

test("a flat-layout service at src/templates stops the command before any write", async () => {
  const root = await flatProject();
  for (const kind of ["email", "pdf"])
    await expect(plan(root, [kind, "Welcome", "--service", "accounts"])).rejects.toMatchObject({
      code: ADD_FAILURE_CODES.templatesFolderTaken,
      message: expect.stringContaining("relkit migrate layout"),
    });
  await rm(join(root, "src/templates"), { recursive: true });
  const flat = await plan(root, ["email", "Welcome", "--service", "accounts"]);
  expect(flat.operations.map((operation) => operation.path)).toEqual(
    expect.arrayContaining([
      "src/accounts/emails/welcome.email.ts",
      "src/templates/emails/welcome.tsx",
    ]),
  );
});

test("a react outside the engines' range stops before any write and names both", async () => {
  const root = await project("api");
  const path = join(root, "package.json");
  const manifest = JSON.parse(await readFile(path, "utf8"));
  manifest.dependencies.react = "17.0.2";
  await writeFile(path, JSON.stringify(manifest, null, 2));
  await expect(plan(root, ["email", "Welcome", "--service", "hello"])).rejects.toThrow(
    /react 17\.0\.2.*\^18\.0\.0 \|\| \^19\.0\.0/,
  );
});
