/**
 * The generated files that type and load templates: the names and ids in the context registry,
 * `template-checks.ts` under the project's own `tsc`, the boundary of `src/templates`, the lazy
 * template loaders of the manifest and the build, and a layout move that leaves templates alone.
 */
import { expect, test } from "bun:test";
import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../src/commands/build.js";
import { runCli } from "../src/main.js";
import { registerCommandCleanup } from "../../../tests/fixtures/cli/commands-core-fixture.js";
import {
  check,
  coded,
  descriptor,
  template,
  templateProject,
  tsconfig,
  write,
} from "./template-project.js";

registerCommandCleanup();

const GENERATED = ".relkit/generated";
const read = (root: string, path: string) => readFile(join(root, path), "utf8");

/** An application with one receipt email and one invoice PDF and their templates. */
async function application(layout: "flat" | "grouped" = "flat"): Promise<string> {
  const root = await templateProject(layout);
  const base = layout === "flat" ? "src/hello" : "src/services/hello";
  await descriptor(root, `${base}/emails/order-receipt.email.ts`, { id: "hello.receipt" });
  await descriptor(root, `${base}/pdfs/invoice.pdf.ts`, { id: "hello.invoice" });
  await template(root, "src/templates/emails/order-receipt.tsx", "hello.receipt");
  await template(root, "src/templates/pdfs/invoice.tsx", "hello.invoice");
  await write(
    root,
    "src/templates/emails/components/email-layout.tsx",
    "export function EmailLayout(props: { title: string }) {\n  return props.title;\n}\n",
  );
  return root;
}

test("the registry names templates and ids, sorted and byte for byte stable", async () => {
  const root = await application();
  expect((await check(root)).ok).toBe(true);
  const registry = await read(root, `${GENERATED}/context-registry.d.ts`);
  expect(registry).toContain('    interface EmailTemplates {\n      "order-receipt": true;\n    }');
  expect(registry).toContain("    interface PdfTemplates {\n      invoice: true;\n    }");
  expect(registry).not.toContain("email-layout");
  expect(registry).toContain(
    '    readonly "hello.receipt": typeof import("../../src/hello/emails/order-receipt.email.js")["default"];',
  );
  expect(registry).toContain(
    '    readonly "hello.invoice": typeof import("../../src/hello/pdfs/invoice.pdf.js")["default"];',
  );
  expect((await check(root)).ok).toBe(true);
  expect(await read(root, `${GENERATED}/context-registry.d.ts`)).toBe(registry);
  // A template and a descriptor saved later appear on the next check, as under relkit dev.
  await descriptor(root, "src/hello/emails/welcome.email.ts", { id: "hello.welcome" });
  await template(root, "src/templates/emails/welcome.tsx", "hello.welcome");
  expect((await check(root)).ok).toBe(true);
  const next = await read(root, `${GENERATED}/context-registry.d.ts`);
  expect(next).toContain('      "order-receipt": true;\n      welcome: true;');
  expect(next).toContain('    readonly "hello.welcome": typeof import(');
});

test("template-checks.ts asserts each descriptor and the project's tsc passes", async () => {
  const root = await application();
  await descriptor(root, "src/hello/emails/order-refund.email.ts", {
    id: "hello.refund",
    template: "order-receipt",
  });
  await tsconfig(root);
  const result = await check(root, true);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  const checks = await read(root, `${GENERATED}/template-checks.ts`);
  expect(checks).toContain('satisfies EmailTemplateFor<"hello.receipt">;');
  expect(checks).toContain('satisfies EmailTemplateFor<"hello.refund">;');
  expect(checks).toContain('satisfies PdfTemplateFor<"hello.invoice">;');
  expect(checks.match(/import type Template\d+ from/gu)).toHaveLength(2);
  expect(checks).not.toMatch(/^import .*\.(?:email|pdf)\.js";$/mu);
});

test("a template that requires a field the input lacks fails and names all three", async () => {
  const root = await application();
  await write(
    root,
    "src/templates/emails/order-receipt.tsx",
    `import type { TemplateProps } from "relkit/emails";

export default function Receipt(props: TemplateProps<"hello.receipt"> & { trackingUrl: string }) {
  return props.trackingUrl;
}
`,
  );
  await tsconfig(root);
  const result = await check(root, true);
  expect(result.ok).toBe(false);
  const failure = result.diagnostics.find(
    (entry) => entry.descriptorId === "hello.receipt" && !entry.code.startsWith("RELKIT_EXPORT_"),
  );
  expect(failure?.message).toContain('"hello.receipt"');
  expect(failure?.message).toContain("src/templates/emails/order-receipt.tsx");
  expect(failure?.message).toContain("trackingUrl");
});

test("a project with PDFs only imports nothing from relkit/emails and type-checks", async () => {
  const root = await templateProject();
  await descriptor(root, "src/hello/pdfs/invoice.pdf.ts", { id: "hello.invoice" });
  await template(root, "src/templates/pdfs/invoice.tsx", "hello.invoice");
  await tsconfig(root);
  const result = await check(root, true);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(await read(root, `${GENERATED}/template-checks.ts`)).not.toContain("relkit/emails");
});

test("removing the last descriptor leaves an empty template-checks.ts and tsc passing", async () => {
  const root = await templateProject();
  await descriptor(root, "src/hello/emails/order-receipt.email.ts", { id: "hello.receipt" });
  await template(root, "src/templates/emails/order-receipt.tsx", "hello.receipt");
  await tsconfig(root);
  expect((await check(root, true)).ok).toBe(true);
  await rm(join(root, "src/hello/emails"), { recursive: true });
  await rm(join(root, "src/templates"), { recursive: true });
  const result = await check(root, true);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(await read(root, `${GENERATED}/template-checks.ts`)).not.toContain("satisfies");
});

test("a template may import src/templates and src/platform, and nothing of a service", async () => {
  const root = await application();
  await template(
    root,
    "src/templates/emails/order-receipt.tsx",
    "hello.receipt",
    'import { EmailLayout } from "./components/email-layout.js";\nvoid EmailLayout;',
  );
  const clean = await check(root);
  expect(coded(clean, "RELKIT_DOMAIN_BOUNDARY"), JSON.stringify(clean.diagnostics)).toEqual([]);
  await template(
    root,
    "src/templates/emails/order-receipt.tsx",
    "hello.receipt",
    'import hello from "../../hello/service.js";\nvoid hello;',
  );
  expect(coded(await check(root), "RELKIT_DOMAIN_BOUNDARY")).toEqual([
    expect.objectContaining({ message: expect.stringContaining("src/hello/service.ts") }),
  ]);
  await template(
    root,
    "src/templates/emails/order-receipt.tsx",
    "hello.receipt",
    'import type receipt from "../../hello/emails/order-receipt.email.js";\nexport type Receipt = typeof receipt;',
  );
  expect(coded(await check(root), "RELKIT_DOMAIN_BOUNDARY")).toEqual([
    expect.objectContaining({
      message: expect.stringContaining("src/hello/emails/order-receipt.email.ts"),
      suggestion: expect.stringContaining('TemplateProps<"hello.receipt">'),
    }),
  ]);
});

test("check loads no template, and the manifest imports each one lazily", async () => {
  const root = await application();
  // Loading this template, or the engine it imports, would fail the check.
  await write(
    root,
    "src/templates/emails/order-receipt.tsx",
    'import "react-email";\nthrow new Error("the template was loaded");\nexport default function Receipt() {\n  return "";\n}\n',
  );
  const result = await check(root);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  const manifest = await read(root, `${GENERATED}/runtime.manifest.ts`);
  expect(manifest).toContain(
    // Each path is a code literal with "/" escaped, as the build writes every generated string.
    'templates: { emails: { "hello.receipt": () => import("..\\u002F..\\u002Fsrc\\u002Ftemplates\\u002Femails\\u002Forder-receipt.tsx") }, pdfs: { "hello.invoice": () => import("..\\u002F..\\u002Fsrc\\u002Ftemplates\\u002Fpdfs\\u002Finvoice.tsx") } },',
  );
});

test("relkit build includes the template", async () => {
  const root = await templateProject();
  await descriptor(root, "src/hello/pdfs/invoice.pdf.ts", { id: "hello.invoice" });
  await write(
    root,
    "src/templates/pdfs/invoice.tsx",
    'export default function Invoice() {\n  return "INVOICE_TEMPLATE_MARKER";\n}\n',
  );
  const built = await buildProject({ projectRoot: root, typecheck: false });
  expect(built.ok, JSON.stringify(built.diagnostics)).toBe(true);
  const directory = join(root, ".relkit/build");
  const files = (await readdir(directory, { recursive: true })).filter((file) =>
    /\.m?js$/u.test(file),
  );
  const texts = await Promise.all(files.map((file) => readFile(join(directory, file), "utf8")));
  expect(texts.some((text) => text.includes("INVOICE_TEMPLATE_MARKER"))).toBe(true);
});

test("relkit migrate layout leaves src/templates alone and the moved ids still resolve", async () => {
  const root = await application();
  await tsconfig(root);
  // The staged move runs the project's typecheck script: plain tsc here.
  const manifest = JSON.parse(await read(root, "package.json"));
  await write(
    root,
    "package.json",
    `${JSON.stringify({ ...manifest, scripts: { typecheck: "tsc --noEmit -p tsconfig.json" } }, null, 2)}\n`,
  );
  expect((await check(root, true)).ok).toBe(true);
  const before = await Promise.all(
    ["emails/order-receipt.tsx", "pdfs/invoice.tsx", "emails/components/email-layout.tsx"].map(
      (file) => read(root, `src/templates/${file}`),
    ),
  );
  const output: string[] = [];
  const code = await runCli(["migrate", "layout", "--write", "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
  });
  expect(code, output.join("\n")).toBe(0);
  const after = await Promise.all(
    ["emails/order-receipt.tsx", "pdfs/invoice.tsx", "emails/components/email-layout.tsx"].map(
      (file) => read(root, `src/templates/${file}`),
    ),
  );
  expect(after).toEqual(before);
  const result = await check(root, true);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(await read(root, `${GENERATED}/context-registry.d.ts`)).toContain(
    '    readonly "hello.receipt": typeof import("../../src/services/hello/emails/order-receipt.email.js")["default"];',
  );
});
