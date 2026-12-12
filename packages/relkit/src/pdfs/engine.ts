/**
 * Loads the PDF engine, `takumi-pdf`, on the first render. It is the one place RelKit imports the
 * engine, so evaluating a descriptor, `relkit check` and an application without PDFs load nothing
 * of it. The engine is pinned to one version, because it is pre-1.0.
 */
import type { IntegrationDependencyRequirement } from "../contracts/index.js";
import { PdfEngineMissingError } from "./runtime-errors.js";

/**
 * The one version of `takumi-pdf` RelKit supports.
 * @experimental PDFs are Labs and can change in any release.
 */
export const TAKUMI_PDF_VERSION = "0.22.2";

/**
 * The engine as a selected runtime dependency: `relkit build` lists it at the pin in the build's
 * `package.json` when the application defines a PDF.
 * @experimental PDFs are Labs and can change in any release.
 */
export const PDF_ENGINE_REQUIREMENTS: readonly IntegrationDependencyRequirement[] = [
  {
    package: "takumi-pdf",
    supportedRange: TAKUMI_PDF_VERSION,
    installSection: "dependencies",
    capabilities: ["pdf"],
    phases: ["runtime"],
  },
];

/** A font file as the engine registers it. */
export interface PdfEngineFont {
  readonly data: Uint8Array;
  readonly name?: string;
  readonly weight?: number;
  readonly style?: string;
}

/** What RelKit uses of the engine: one renderer that holds the registered fonts. */
export interface PdfEngine {
  readonly registerFont: (font: PdfEngineFont) => Promise<readonly { readonly name: string }[]>;
  readonly render: (
    node: unknown,
    options: Readonly<Record<string, unknown>>,
  ) => Promise<Uint8Array>;
  readonly primitives: {
    readonly PageNumber: (props?: unknown) => unknown;
    readonly TotalPages: (props?: unknown) => unknown;
  };
}

let loaded: PdfEngine | undefined;
let loading: Promise<PdfEngine> | undefined;

/** The engine once `loadPdfEngine` has finished, else undefined. */
export function loadedPdfEngine(): PdfEngine | undefined {
  return loaded;
}

/**
 * Loads `takumi-pdf` once and creates its renderer; later calls return the same engine.
 * @returns The engine.
 * @throws The import error when `takumi-pdf` is not installed.
 * @example const engine = await loadPdfEngine();
 * @experimental PDFs are Labs and can change in any release.
 */
export function loadPdfEngine(): Promise<PdfEngine> {
  if (loaded !== undefined) return Promise.resolve(loaded);
  loading ??= Promise.all([import("takumi-pdf"), import("takumi-pdf/primitives")]).then(
    ([engine, primitives]) => {
      const renderer = new engine.PdfRenderer();
      loaded = Object.freeze({
        registerFont: (font: PdfEngineFont) => renderer.registerFont(font as never),
        render: (node: unknown, options: Readonly<Record<string, unknown>>) =>
          renderer.render(node as never, options as never),
        primitives: {
          PageNumber: primitives.PageNumber as (props?: unknown) => unknown,
          TotalPages: primitives.TotalPages as (props?: unknown) => unknown,
        },
      });
      return loaded;
    },
    (cause: unknown) => {
      loading = undefined;
      throw cause;
    },
  );
  return loading;
}

/**
 * Checks the installed version and loads the engine at server start, so a missing or other
 * version fails startup rather than the first render.
 * @param installed - The version of the installed `takumi-pdf`, or undefined when it does not
 *   resolve; the server reads it from the package's `package.json`.
 * @returns The engine.
 * @throws PdfEngineMissingError when it is missing or not the pinned version.
 * @example await ensurePdfEngine("0.22.2");
 * @experimental PDFs are Labs and can change in any release.
 */
export async function ensurePdfEngine(installed: string | undefined): Promise<PdfEngine> {
  if (installed !== TAKUMI_PDF_VERSION)
    throw new PdfEngineMissingError(TAKUMI_PDF_VERSION, installed);
  return loadPdfEngine();
}
