/** Verifies `relkit add pdf-block` against the pdfcn registry at the recorded commit. */
import { expect } from "bun:test";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import { templateNames } from "../../packages/cli/src/compiler/template-files.ts";
import {
  ADD_FAILURE_CODES,
  formatScaffoldPlan,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import { add, linkDependencies, project, withoutStarterExports } from "./add-acceptance-fixture.js";
import { registerAddCleanup, addTest as test } from "./add-acceptance-fixture.js";

registerAddCleanup();

const engines = resolve(import.meta.dir, "../../packages/relkit/node_modules");
const BLOCKS = "src/templates/pdfs/blocks";
const plan = (root: string, args: readonly string[]) =>
  planAdd(normalizeAddRequest([...args, "--project-root", root]));

/** Links the PDF engine and React, as an install of the added packages would. */
async function linkEngines(root: string): Promise<void> {
  await linkDependencies(root);
  for (const name of ["react", "takumi-pdf", "@types/react"]) {
    await mkdir(join(root, "node_modules", name, ".."), { recursive: true });
    await symlink(join(engines, name), join(root, "node_modules", name)).catch(() => undefined);
  }
}

test("invoice-minimal lists its files, writes them under the blocks folder and checks", async () => {
  const root = await project("api");
  const preview = formatScaffoldPlan(await plan(root, ["pdf-block", "invoice-minimal"]));
  expect(preview).toContain(`${BLOCKS}/invoice-minimal/invoice-minimal.tsx`);
  expect(preview).toContain(`${BLOCKS}/lib/pdf-primitives.tsx`);
  const result = await add(root, ["pdf-block", "invoice-minimal"]);
  expect(result.createdFiles.every((file) => file.startsWith(`${BLOCKS}/`))).toBe(true);
  expect(result.createdFiles).toContain(`${BLOCKS}/invoice-minimal/invoice-minimal.tsx`);
  expect(result.updatedFiles).toEqual(["package.json", "tsconfig.json"]);
  expect(result.notes?.join("\n")).toContain("are yours to edit");
  const block = await readFile(join(root, BLOCKS, "invoice-minimal/invoice-minimal.tsx"), "utf8");
  expect(block).not.toContain("@/");
  expect(block).toContain('from "../components/theme-provider.js"');
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  expect(manifest.dependencies["takumi-pdf"]).toBe("0.22.2");
  expect(templateNames(root, "pdf")).toEqual([]);
  await linkEngines(root);
  const { diagnostics } = await checkProject({ projectRoot: root });
  expect(
    withoutStarterExports(root, diagnostics).filter((diagnostic) => diagnostic.severity !== "info"),
  ).toEqual([]);

  const again = await plan(root, ["pdf-block", "invoice-minimal"]).then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(again).toMatchObject({ code: ADD_FAILURE_CODES.collision });
  expect(String((again as Error).message)).toContain("--overwrite");
  const page = join(root, BLOCKS, "components/page-header/page-header.tsx");
  await writeFile(page, "// edited\n");
  const replaced = await add(root, ["pdf-block", "invoice-minimal", "--overwrite"]);
  expect(replaced.updatedFiles).toContain(`${BLOCKS}/components/page-header/page-header.tsx`);
  expect(await readFile(page, "utf8")).not.toBe("// edited\n");
}, 180_000);

test("an unreachable registry fails with its code and writes nothing", async () => {
  const root = await project("api");
  const before = await readFile(join(root, "package.json"), "utf8");
  const fetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("getaddrinfo ENOTFOUND raw.githubusercontent.com");
  }) as unknown as typeof globalThis.fetch;
  try {
    const failure = await plan(root, ["pdf-block", "invoice-minimal"]).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({ code: ADD_FAILURE_CODES.pdfBlockRegistry });
    expect(String((failure as Error).message)).toContain(
      "Could not read the pdfcn block invoice-minimal",
    );
  } finally {
    globalThis.fetch = fetch;
  }
  expect(await readFile(join(root, "package.json"), "utf8")).toBe(before);
});

test("a block RelKit does not offer fails before any fetch", async () => {
  const root = await project("api");
  const failure = await plan(root, ["pdf-block", "not-a-block"]).then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(failure).toMatchObject({ code: ADD_FAILURE_CODES.usage });
  expect(String((failure as Error).message)).toContain("invoice-minimal");
});
