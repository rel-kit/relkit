/**
 * Renders every block `relkit add pdf-block` offers, fetched at the recorded pdfcn commit and placed
 * as the command places it, with relkit's `takumi-pdf` pin. A release that moves the pin or the
 * commit runs this first.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDF_BLOCKS } from "../../packages/cli/src/scaffolding/pdfcn-registry.ts";
import {
  PDF_BLOCK_PACKAGES,
  PDF_BLOCK_SOURCE,
} from "../../packages/cli/src/scaffolding/template-engines.ts";
import { TAKUMI_PDF_VERSION } from "../../packages/relkit/src/pdfs/runtime.ts";
import { blockProject, placeBlock, removeBlock, renderBlock } from "./pdf-block-fixture.js";

const RELKIT = resolve(import.meta.dirname, "../../packages/relkit");

describe("pdfcn blocks at the recorded commit", () => {
  test("the takumi-pdf pin and the pdfcn commit are one record", async () => {
    const manifest = JSON.parse(await readFile(resolve(RELKIT, "package.json"), "utf8")) as {
      readonly peerDependencies: Readonly<Record<string, string>>;
    };
    const installed = JSON.parse(
      await readFile(resolve(RELKIT, "node_modules/takumi-pdf/package.json"), "utf8"),
    ) as { readonly version: string };
    expect(PDF_BLOCK_SOURCE.takumiPdf).toBe(TAKUMI_PDF_VERSION);
    expect(manifest.peerDependencies["takumi-pdf"]).toBe(PDF_BLOCK_SOURCE.takumiPdf);
    expect(installed.version).toBe(PDF_BLOCK_SOURCE.takumiPdf);
    expect(PDF_BLOCK_SOURCE.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  let root = "";
  beforeAll(async () => {
    root = await blockProject();
  }, 120_000);
  afterAll(async () => {
    if (root !== "") await removeBlock(root);
  });

  for (const block of PDF_BLOCKS)
    test(`${block} renders with the pin`, async () => {
      const { file, packages } = await placeBlock(root, block);
      for (const name of packages) expect(Object.keys(PDF_BLOCK_PACKAGES)).toContain(name);
      const bytes = await renderBlock(file);
      expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
    }, 60_000);
});
