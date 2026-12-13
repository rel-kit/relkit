/**
 * `relkit check` resolves each email and PDF to a template directly in `src/templates/emails/` or
 * `src/templates/pdfs/`, in both layouts and nowhere else, and reports a missing template, an
 * accidental shared template, a flat-layout service at `src/templates`, a `tsconfig.json`
 * without the template settings, and a descriptor without examples.
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../../../tests/fixtures/cli/commands-core-fixture.js";
import {
  check,
  coded,
  descriptor,
  template,
  templateProject,
  tsconfig,
  TEMPLATE_TSCONFIG,
  write,
} from "./template-project.js";

registerCommandCleanup();

const RECEIPT = "src/hello/emails/order-receipt.email.ts";
const MISSING = "RELKIT_EMAIL_TEMPLATE_MISSING";
const SHARED = "RELKIT_TEMPLATE_SHARED_BY_NAME";

/** An application with the receipt email and, optionally, a template at one path. */
async function receipt(path?: string): Promise<string> {
  const root = await templateProject();
  await descriptor(root, RECEIPT, { id: "hello.receipt" });
  if (path !== undefined) await template(root, path, "hello.receipt");
  return root;
}

test("a missing email template fails and names the descriptor and the expected path", async () => {
  const result = await check(await receipt());
  expect(result.ok).toBe(false);
  expect(coded(result, MISSING)).toEqual([
    expect.objectContaining({
      severity: "error",
      file: RECEIPT,
      message: expect.stringMatching(
        /"hello\.receipt".*src\/templates\/emails\/order-receipt\.tsx/u,
      ),
    }),
  ]);
});

for (const [where, path] of [
  ["inside a service", "src/hello/templates/emails/order-receipt.tsx"],
  ["in src/platform/templates", "src/platform/templates/order-receipt.tsx"],
  ["in a subfolder", "src/templates/emails/components/order-receipt.tsx"],
] as const)
  test(`a template only ${where} is not found`, async () => {
    const result = await check(await receipt(path));
    expect(coded(result, MISSING)).toEqual([
      expect.objectContaining({
        message: expect.stringContaining("src/templates/emails/order-receipt.tsx"),
      }),
    ]);
  });

test("a missing PDF template fails with the PDF code", async () => {
  const root = await templateProject();
  await descriptor(root, "src/hello/pdfs/invoice.pdf.ts", { id: "hello.invoice" });
  const result = await check(root);
  expect(coded(result, "RELKIT_PDF_TEMPLATE_MISSING")).toEqual([
    expect.objectContaining({ message: expect.stringContaining("src/templates/pdfs/invoice.tsx") }),
  ]);
});

for (const layout of ["flat", "grouped"] as const)
  test(`the ${layout} layout resolves by file name and by template`, async () => {
    const root = await templateProject(layout);
    const base = layout === "flat" ? "src/hello" : "src/services/hello";
    await descriptor(root, `${base}/emails/order-receipt.email.ts`, { id: "hello.receipt" });
    await descriptor(root, `${base}/emails/order-refund.email.ts`, {
      id: "hello.refund",
      template: "order-receipt",
    });
    await template(root, "src/templates/emails/order-receipt.tsx", "hello.receipt");
    const result = await check(root);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    const graph = JSON.parse(
      await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8"),
    );
    const node = (id: string) => graph.nodes.find((entry: { id: string }) => entry.id === id);
    expect(node("hello.receipt").template).toBe("src/templates/emails/order-receipt.tsx");
    expect(node("hello.refund").template).toBe("src/templates/emails/order-receipt.tsx");
    expect(coded(result, SHARED)).toEqual([]);
  });

/** Two services, each with `pdfs/invoice.pdf.ts`, and the shared template. */
async function invoices(templates: { readonly hello?: string; readonly billing?: string }) {
  const root = await templateProject();
  await write(
    root,
    "src/billing/service.ts",
    'import { defineService } from "relkit";\n\nexport default defineService({});\n',
  );
  await descriptor(root, "src/hello/pdfs/invoice.pdf.ts", {
    id: "hello.invoice",
    ...(templates.hello === undefined ? {} : { template: templates.hello }),
  });
  await descriptor(root, "src/billing/pdfs/invoice.pdf.ts", {
    id: "billing.invoice",
    ...(templates.billing === undefined ? {} : { template: templates.billing }),
  });
  await template(root, "src/templates/pdfs/invoice.tsx", "hello.invoice");
  await template(root, "src/templates/pdfs/order-receipt.tsx", "billing.invoice");
  return root;
}

test("two descriptors that share a template by name pass with one warning naming both", async () => {
  const result = await check(await invoices({}));
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(coded(result, SHARED)).toEqual([
    expect.objectContaining({
      severity: "warning",
      message: expect.stringMatching(
        /"billing\.invoice", "hello\.invoice".*src\/templates\/pdfs\/invoice\.tsx/u,
      ),
      suggestion: expect.stringContaining('template: "invoice"'),
    }),
  ]);
});

test("a descriptor that names another's template, or both naming it, get no warning", async () => {
  expect(coded(await check(await invoices({ billing: "order-receipt" })), SHARED)).toEqual([]);
  expect(
    coded(await check(await invoices({ hello: "invoice", billing: "invoice" })), SHARED),
  ).toEqual([]);
});

test("a flat-layout service at src/templates fails beside an email, and passes without one", async () => {
  const root = await receipt("src/templates/emails/order-receipt.tsx");
  const service = (root: string) =>
    Promise.all([
      write(
        root,
        "src/templates/functions/render.function.ts",
        `import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export default defineFunction({
  id: "templates.render",
  input: s.object({}),
  output: s.object({}),
  handler: async () => ({}),
});
`,
      ),
      write(
        root,
        "src/templates/service.ts",
        `import { defineService } from "relkit";
import render from "./functions/render.function.js";

export default defineService({ functions: { render } });
`,
      ),
    ]);
  await service(root);
  const taken = await check(root);
  expect(coded(taken, "RELKIT_TEMPLATES_FOLDER_TAKEN")).toEqual([
    expect.objectContaining({
      severity: "error",
      message: expect.stringContaining('"templates"'),
      suggestion: expect.stringContaining("relkit migrate layout --write"),
    }),
  ]);
  const plain = await templateProject();
  await service(plain);
  const result = await check(plain);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(coded(result, "RELKIT_TEMPLATES_FOLDER_TAKEN")).toEqual([]);
});

test("tsconfig.json without the three settings is one diagnostic that names each", async () => {
  const root = await receipt("src/templates/emails/order-receipt.tsx");
  await tsconfig(root, { compilerOptions: { strict: true }, include: ["src/**/*.ts"] });
  const findings = coded(await check(root), "RELKIT_TEMPLATE_TSCONFIG");
  expect(findings).toHaveLength(1);
  expect(findings[0]!.message).toContain('"jsx": "react-jsx"');
  expect(findings[0]!.message).toContain("src/templates/**/*.tsx");
  expect(findings[0]!.message).toContain(".relkit/generated/template-checks.ts");
});

test("tsconfig.json with the settings, or including templates through src/**/*.tsx, passes", async () => {
  const root = await receipt("src/templates/emails/order-receipt.tsx");
  await tsconfig(root);
  expect(coded(await check(root), "RELKIT_TEMPLATE_TSCONFIG")).toEqual([]);
  await tsconfig(root, { ...TEMPLATE_TSCONFIG, include: ["src/**/*.ts", "src/**/*.tsx"] });
  expect(coded(await check(root), "RELKIT_TEMPLATE_TSCONFIG")).toEqual([]);
});

test("an email without examples passes with a coded warning", async () => {
  const root = await templateProject();
  await descriptor(root, RECEIPT, { id: "hello.receipt", examples: "{}" });
  await template(root, "src/templates/emails/order-receipt.tsx", "hello.receipt");
  const result = await check(root);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(coded(result, "RELKIT_TEMPLATE_EXAMPLES_MISSING")).toEqual([
    expect.objectContaining({
      severity: "warning",
      message: expect.stringContaining('"hello.receipt"'),
    }),
  ]);
});

test("the graph keeps the examples in declared order", async () => {
  const root = await templateProject();
  await descriptor(root, RECEIPT, {
    id: "hello.receipt",
    examples: '{ refunded: { name: "B" }, paid: { name: "A" } }',
  });
  await template(root, "src/templates/emails/order-receipt.tsx", "hello.receipt");
  expect((await check(root)).ok).toBe(true);
  const graph = JSON.parse(
    await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8"),
  );
  const node = graph.nodes.find((entry: { id: string }) => entry.id === "hello.receipt");
  expect(node.examples).toEqual([
    { name: "refunded", input: { name: "B" } },
    { name: "paid", input: { name: "A" } },
  ]);
});
