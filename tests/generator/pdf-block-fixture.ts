/** Fetches pdfcn blocks at the recorded commit and renders them with RelKit's PDF engine. */
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Effect } from "effect";
import { fetchPdfcnBlockEffect } from "../../packages/cli/src/scaffolding/pdfcn-registry.ts";
import { placeBlockFiles } from "../../packages/cli/src/scaffolding/render-pdf-block.ts";
import { PDF_BLOCK_PACKAGES } from "../../packages/cli/src/scaffolding/template-engines.ts";
import { renderPdf } from "../../packages/relkit/src/pdfs/client-render.ts";
import { definePdf } from "../../packages/relkit/src/pdfs/define-pdf.ts";
import { createPdfBindings } from "../../packages/relkit/src/pdfs/server-bindings.ts";
import { s } from "../../packages/relkit/src/schema/index.ts";

const RELKIT = resolve(import.meta.dirname, "../../packages/relkit");
const FONTS = join(RELKIT, "assets/fonts");

/**
 * Makes a folder that resolves what blocks import: `qrcode` from npm at the recorded version, and
 * `react` and `takumi-pdf` linked from relkit, so a block renders with relkit's engine.
 * @returns The folder.
 */
export async function blockProject(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-pdf-block-"));
  const qrcode = PDF_BLOCK_PACKAGES.qrcode!.find((entry) => entry.name === "qrcode")!;
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ name: "pdf-blocks", private: true, dependencies: { qrcode: qrcode.version } }),
  );
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { jsx: "react-jsx", module: "esnext" } }),
  );
  const install = Bun.spawnSync(["bun", "install", "--silent"], { cwd: root });
  if (install.exitCode !== 0) throw new Error(`bun install failed: ${install.stderr.toString()}`);
  for (const name of ["react", "takumi-pdf"])
    await symlink(join(RELKIT, "node_modules", name), join(root, "node_modules", name));
  return root;
}

/**
 * Writes one block and its dependencies into a folder, as `relkit add pdf-block` places them.
 * @param root - A folder from `blockProject`.
 * @param block - The block's name.
 * @returns The block's file and the npm packages its items list.
 */
export async function placeBlock(
  root: string,
  block: string,
): Promise<{ file: string; packages: readonly string[] }> {
  const fetched = await Effect.runPromise(fetchPdfcnBlockEffect(block));
  for (const file of placeBlockFiles(fetched.files)) {
    await mkdir(dirname(join(root, file.path)), { recursive: true });
    await writeFile(join(root, file.path), file.content);
  }
  return {
    file: join(root, `src/templates/pdfs/blocks/${block}/${block}.tsx`),
    packages: fetched.packages,
  };
}

/**
 * Renders a placed block's `…Document` export with its sample data on A4.
 * @param file - The block's file.
 * @returns The PDF bytes.
 */
export async function renderBlock(file: string): Promise<Uint8Array> {
  const module = (await import(file)) as Record<string, unknown>;
  const name = Object.keys(module).find((key) => key.endsWith("Document"));
  if (name === undefined) throw new Error(`${file} exports no Document component.`);
  const Document = module[name] as (props: object) => unknown;
  const descriptor = definePdf({
    id: "blocks.preview",
    input: s.object({}),
    size: "a4",
    filename: "block.pdf",
  });
  const binding = createPdfBindings({
    graph: { nodes: [{ kind: "pdf", id: "blocks.preview" }] },
    templates: { "blocks.preview": async () => ({ default: () => Document({}) }) },
    readDefaultFont: async (font) => new Uint8Array(await readFile(join(FONTS, font))),
    listFonts: async () => [],
    readAsset: async () => undefined,
  })["blocks.preview"]!;
  return (await renderPdf(descriptor, {}, binding)).bytes;
}

/**
 * Removes a folder `blockProject` made.
 * @param root - The folder.
 */
export async function removeBlock(root: string): Promise<void> {
  await rm(root, { recursive: true, force: true });
}
