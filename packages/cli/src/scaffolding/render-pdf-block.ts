/**
 * Plans `relkit add pdf-block <name>`: fetches the block and its dependencies at the recorded pdfcn
 * revision, places every file under `src/templates/pdfs/blocks/`, where no file is a template, and
 * rewrites each import to the file's new place. A file that exists is replaced only with
 * `--overwrite`. The copies are the developer's: upstream fixes do not arrive on their own.
 */

import { join, posix } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { ADD_FAILURE_CODES, AddScaffoldError, type AddRequest } from "create-relkit/add-types";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { domainError, domainTry, scaffoldErrors } from "create-relkit/generator-errors";
import { rewriteBlockSource } from "./pdf-block-rewrite.js";
import { fetchPdfcnBlockEffect, PDF_BLOCKS, type PdfcnFile } from "./pdfcn-registry.js";
import { PlanBuilder } from "./plan-builder.js";
import { PDF_BLOCK_PACKAGES, PDF_BLOCK_SOURCE } from "./template-engines.js";
import { prepareTemplateProjectEffect } from "./template-project-preparation.js";

/** The folder blocks go in; files below `src/templates/pdfs/` are not templates. */
export const PDF_BLOCKS_FOLDER = "src/templates/pdfs/blocks";

/**
 * Plans the block.
 * @param builder - Per-request planning owner.
 * @param request - The normalized request.
 * @returns The project-relative paths of the block's files.
 */
export const renderPdfBlockEffect = Effect.fn("Scaffold.renderPdfBlock")(
  function* (builder: PlanBuilder, request: Extract<AddRequest, { kind: "pdf-block" }>) {
    if (!PDF_BLOCKS.includes(request.name as (typeof PDF_BLOCKS)[number]))
      return yield* domainError(
        new AddScaffoldError(
          ADD_FAILURE_CODES.usage,
          `pdfcn has no block named ${request.name} that RelKit offers. Offered blocks: ${PDF_BLOCKS.join(", ")}.`,
        ),
      );
    yield* prepareTemplateProjectEffect(builder, "pdf");
    const block = yield* fetchPdfcnBlockEffect(request.name);
    for (const name of block.packages) {
      const packages = PDF_BLOCK_PACKAGES[name];
      if (packages === undefined)
        return yield* domainError(
          new AddScaffoldError(
            ADD_FAILURE_CODES.validation,
            `The pdfcn block ${request.name} needs the package ${name}, which this RelKit release has no version for. Nothing was written.`,
          ),
        );
      for (const engine of packages) yield* builder.engineEffect(engine);
    }
    const placed = yield* domainTry(() => placeBlockFiles(block.files));
    const fs = yield* GeneratorFileSystem;
    const existing: string[] = [];
    for (const file of placed)
      if ((yield* fs.metadata(join(builder.discovery.projectRoot, file.path))) !== undefined)
        existing.push(file.path);
    if (existing.length > 0 && !request.overwrite)
      return yield* domainError(
        new AddScaffoldError(
          ADD_FAILURE_CODES.collision,
          `These files of the block exist: ${existing.join(", ")}. Nothing was written. Pass --overwrite to replace them.`,
        ),
      );
    for (const file of placed) {
      if (existing.includes(file.path)) yield* builder.updateEffect(file.path, () => file.content);
      else yield* builder.createEffect(file.path, file.content);
    }
    yield* builder.noteEffect(
      `The files under ${PDF_BLOCKS_FOLDER} are yours to edit: they are copied from pdfcn at commit ${PDF_BLOCK_SOURCE.commit.slice(0, 12)}, and upstream fixes do not arrive on their own.`,
    );
    yield* builder.noteEffect(
      "The blocks name the fonts sans-serif, serif and monospace, which render with Inter until you add font files under src/templates/pdfs/fonts/ and name them in the theme.",
    );
    return placed.map((file) => file.path);
  },
  (effect) => observeExecution("generator", "planning.renderPdfBlock", scaffoldErrors(effect)),
);

/**
 * pdfcn compiles under TypeScript's `strict`, but not under `exactOptionalPropertyTypes` and
 * `noUncheckedIndexedAccess`, which RelKit projects turn on. The directive keeps the project's
 * check passing; templates that import a block still get its types.
 */
const STRICTNESS_NOTE =
  "// @ts-nocheck: pdfcn writes this file without exactOptionalPropertyTypes and noUncheckedIndexedAccess, which this project turns on. Remove this line once the file compiles with them.\n";

/** A block file at its place in the project. */
export interface PlacedBlockFile {
  readonly path: string;
  readonly content: string;
}

/**
 * Places the registry's files under the blocks folder and rewrites their local imports.
 * @param files - The files of the block and its dependencies.
 * @returns Each file once, with its project-relative path and rewritten content.
 * @throws AddScaffoldError when a local import names no file of the block.
 */
export function placeBlockFiles(files: readonly PdfcnFile[]): readonly PlacedBlockFile[] {
  const unique = new Map(files.map((file) => [file.target, file]));
  const targets = new Map([...unique.keys()].map((target) => [stem(target), target]));
  return [...unique.values()].map((file) => {
    const path = placed(file.target);
    const content = rewriteBlockSource(file.content, file.target, (specifier) => {
      const wanted = specifier.startsWith("@/")
        ? specifier.slice(2)
        : posix.normalize(posix.join(posix.dirname(file.target), specifier));
      const target = targets.get(stem(wanted)) ?? targets.get(`${stem(wanted)}/index`);
      if (target === undefined)
        throw new AddScaffoldError(
          ADD_FAILURE_CODES.validation,
          `${file.target} imports ${specifier}, which is not a file of the block.`,
        );
      const relative = posix.relative(posix.dirname(path), placed(target));
      return (relative.startsWith(".") ? relative : `./${relative}`).replace(/\.tsx?$/, ".js");
    });
    return { path, content: /\.tsx?$/.test(path) ? `${STRICTNESS_NOTE}${content}` : content };
  });
}

/**
 * Maps a registry target to its place: `components/pdf/blocks/<block>/…` to `<block>/…`,
 * `components/pdf/…` to `components/…`, and `lib/…` and `types/…` unchanged.
 * @param target - The registry's target path.
 * @returns The project-relative path.
 */
function placed(target: string): string {
  const inner = target
    .replace(/^components\/pdf\/blocks\//, "")
    .replace(/^components\/pdf\//, "components/");
  return `${PDF_BLOCKS_FOLDER}/${inner}`;
}

/**
 * Drops the extension of a path.
 * @param path - A path.
 * @returns The path without `.ts`, `.tsx` or `.js`.
 */
function stem(path: string): string {
  return path.replace(/\.(tsx?|jsx?)$/, "");
}
