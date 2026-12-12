/**
 * The error `relkit check`, `relkit build` and server start report when the application defines a
 * PDF and `takumi-pdf` is missing from the project's `node_modules`, or is not the one version
 * RelKit supports. It names the installed and the supported version and the install command of
 * the project's package manager.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { TAKUMI_PDF_VERSION } from "relkit/pdfs/runtime";
import { installCommand } from "./check-email-engine.js";

/** Code of the error; documented in the diagnostics catalog. */
export const PDF_ENGINE_MISSING_CODE = "RELKIT_PDF_ENGINE_MISSING";

/**
 * The version of `takumi-pdf` that resolves from a project.
 * @param projectRoot - Absolute project root.
 * @returns The version, or undefined when the package does not resolve.
 */
export function installedPdfEngineVersion(projectRoot: string): string | undefined {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const manifest = join(directory, "node_modules", "takumi-pdf", "package.json");
    if (existsSync(manifest)) {
      const version = (JSON.parse(readFileSync(manifest, "utf8")) as { version?: unknown }).version;
      return typeof version === "string" ? version : undefined;
    }
    if (dirname(directory) === directory) return undefined;
  }
}

/**
 * Reports a missing or other version of the engine as an error when the application defines a PDF.
 * @param projectRoot - Absolute project root.
 * @param graphText - Compiled application graph JSON.
 * @returns One error diagnostic, or none.
 */
export function pdfEngineDiagnostics(
  projectRoot: string,
  graphText: string,
): readonly Diagnostic[] {
  if (!hasPdfs(graphText)) return [];
  const installed = installedPdfEngineVersion(projectRoot);
  if (installed === TAKUMI_PDF_VERSION) return [];
  const command = installCommand(projectRoot, [`takumi-pdf@${TAKUMI_PDF_VERSION}`]);
  return [
    createDiagnostic({
      code: PDF_ENGINE_MISSING_CODE,
      severity: "error",
      message:
        installed === undefined
          ? `The application defines a PDF and takumi-pdf is not installed; RelKit supports takumi-pdf ${TAKUMI_PDF_VERSION}.`
          : `The application defines a PDF and takumi-pdf ${installed} is installed; RelKit supports takumi-pdf ${TAKUMI_PDF_VERSION} only.`,
      suggestion: `Run ${command}.`,
    }),
  ];
}

function hasPdfs(graphText: string): boolean {
  try {
    const nodes = (
      JSON.parse(graphText) as { readonly nodes?: readonly { readonly kind?: string }[] }
    ).nodes;
    return (nodes ?? []).some((node) => node.kind === "pdf");
  } catch {
    return false;
  }
}
