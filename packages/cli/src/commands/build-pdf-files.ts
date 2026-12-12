/**
 * Copies what a PDF render reads into the build, beside the server folder, so the built server
 * and the image `relkit docker` builds render the same pages as `relkit dev`: the default font,
 * which ships with `relkit` under `assets/fonts/`, to `pdfs/fonts/`, and the files under
 * `src/templates/pdfs/` (fonts, images and anything a template names by path) to `pdfs/assets/`.
 * Template sources are not copied; the server bundle carries them.
 */
import { cp, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { DEFAULT_PDF_FONT } from "relkit/pdfs/runtime";
import { cliAdapterError, cliPromise } from "../cli-errors.js";
import { Effect } from "effect";

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;

/**
 * Copies the PDF files of a project into a build stage.
 * @param projectRoot - Absolute project root.
 * @param stage - The stage folder that becomes the build folder.
 * @returns Completion once both folders are written.
 */
export const stagePdfFiles = Effect.fn("Project.buildPdfFiles")(function* (
  projectRoot: string,
  stage: string,
) {
  const fonts = relkitFonts(projectRoot);
  if (fonts === undefined)
    return yield* cliAdapterError(
      "build.pdfFiles",
      new Error(
        "The relkit package does not resolve from the project, so its PDF font is missing.",
      ),
    );
  yield* cliPromise("build.pdfFiles", async () => {
    await mkdir(join(stage, "pdfs", "fonts"), { recursive: true });
    for (const { file } of DEFAULT_PDF_FONT.files)
      await cp(join(fonts, file), join(stage, "pdfs", "fonts", file));
    const templates = join(projectRoot, "src", "templates", "pdfs");
    if (existsSync(templates))
      await cp(templates, join(stage, "pdfs", "assets"), {
        recursive: true,
        filter: (source) => !SOURCE.test(source),
      });
  });
});

/** The `assets/fonts` folder of the `relkit` the project resolves. */
function relkitFonts(projectRoot: string): string | undefined {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const fonts = join(directory, "node_modules", "relkit", "assets", "fonts");
    if (existsSync(fonts)) return fonts;
    if (dirname(directory) === directory) return undefined;
  }
}
