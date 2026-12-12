/**
 * PDFs without the email engine: a template that imports everything from `relkit/pdfs` type-checks
 * without react-email, and check and build refuse a PDF when takumi-pdf is missing or another
 * version, naming the installed and the supported version.
 */
import { expect, test } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../src/commands/build.js";
import { registerCommandCleanup } from "../../../tests/fixtures/cli/commands-core-fixture.js";
import { check, coded, descriptor, templateProject, tsconfig, write } from "./template-project.js";

registerCommandCleanup();

const CODE = "RELKIT_PDF_ENGINE_MISSING";

/** An application with one invoice PDF, its template, and no react-email installed. */
async function pdfOnly(): Promise<string> {
  const root = await templateProject();
  await rm(join(root, "node_modules/react-email"), { force: true });
  await descriptor(root, "src/hello/pdfs/invoice.pdf.ts", { id: "hello.invoice" });
  await write(
    root,
    "src/templates/pdfs/invoice.tsx",
    `import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";

export default function Invoice({ name }: TemplateProps<"hello.invoice">) {
  return <div tw="flex flex-col p-8">Invoice for {name}</div>;
}

export function Footer({ name }: TemplateProps<"hello.invoice">) {
  return (
    <span tw="text-xs">
      {name} page <PageNumber /> of <TotalPages />
    </span>
  );
}
`,
  );
  return root;
}

/** Replaces the linked takumi-pdf with an installation of another version. */
async function installTakumi(root: string, version: string): Promise<void> {
  const directory = join(root, "node_modules/takumi-pdf");
  await rm(directory, { force: true, recursive: true });
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "package.json"), JSON.stringify({ name: "takumi-pdf", version }));
}

test("a PDF template importing only relkit/pdfs type-checks without react-email", async () => {
  const root = await pdfOnly();
  await tsconfig(root);
  const result = await check(root, true);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
});

test("check and build fail when takumi-pdf is missing, naming the supported version", async () => {
  const root = await pdfOnly();
  await rm(join(root, "node_modules/takumi-pdf"), { force: true, recursive: true });
  const [failure] = coded(await check(root), CODE);
  expect(failure?.message).toContain("takumi-pdf is not installed");
  expect(failure?.message).toContain("takumi-pdf 0.22.2");
  const built = await buildProject({ projectRoot: root, typecheck: false });
  expect(built.ok).toBe(false);
  expect(coded(built, CODE)).toHaveLength(1);
});

test("check and build fail when takumi-pdf is another version, naming both", async () => {
  const root = await pdfOnly();
  await installTakumi(root, "0.21.0");
  const [failure] = coded(await check(root), CODE);
  expect(failure?.message).toContain("takumi-pdf 0.21.0 is installed");
  expect(failure?.message).toContain("takumi-pdf 0.22.2 only");
  const built = await buildProject({ projectRoot: root, typecheck: false });
  expect(built.ok).toBe(false);
  expect(coded(built, CODE)).toHaveLength(1);
});

test("an application without a PDF needs no takumi-pdf", async () => {
  const root = await templateProject();
  await rm(join(root, "node_modules/takumi-pdf"), { force: true, recursive: true });
  const result = await check(root);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
});
