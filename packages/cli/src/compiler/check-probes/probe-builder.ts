/** Collects the probes of one check and renders the file that holds the type-level ones. */
import { relative } from "node:path";
import type { Diagnostic } from "relkit/diagnostics";
import { PROBE_PRELUDE } from "./probe-prelude.js";
import type {
  HandlerFinding,
  PathInputFinding,
  ProbeFinding,
  ProbePosition,
} from "./probe.types.js";

/** Module of the type-level probes inside the probe directory. */
const ROUTE_PROBES = "relkit-route-probes.ts";

/** Probes, findings and files of one check. */
export class ProbeBuilder {
  readonly diagnostics: Diagnostic[] = [];
  readonly findings: ProbeFinding[] = [];
  readonly pathInputs: PathInputFinding[] = [];
  readonly handlers: HandlerFinding[] = [];
  readonly probes: ProbePosition[] = [];
  readonly files = new Map<string, string>();
  readonly #lines: string[] = [
    `import type { HasMethod, MapName, MapPathInput, NoValue, PathInput, Report, RouteExport, RouteMapEntry, StarName } from "./${PROBE_PRELUDE}.js";`,
    'import type { RouteModuleContract } from "relkit/routes";',
  ];
  #modules = 0;
  #types = 0;

  /**
   * @param projectRoot - Absolute project root for portable source paths.
   * @param directory - Absolute directory of the generated probe files.
   */
  constructor(
    readonly projectRoot: string,
    readonly directory: string,
  ) {}

  /** Declares a route module's types; `parameters` selects its generated contract. */
  module(file: string, parameters: readonly string[] | undefined) {
    const index = this.#modules++;
    const type = `Route${index}`;
    this.#lines.push(
      `type ${type} = typeof import(${JSON.stringify(specifier(this.directory, file))});`,
    );
    if (parameters === undefined) return { type, contract: "never" };
    const union = parameters.map((name) => JSON.stringify(name)).join(" | ");
    const contract = `Contract${index}`;
    this.#lines.push(
      `type ${contract} = RouteModuleContract<${type}${union === "" ? "" : `, ${union}`}>;`,
    );
    return { type, contract };
  }

  /** Adds a one-line probe; returns its index. */
  line(type: string): number {
    this.#lines.push(`export type Probe${this.#types++} = Report<${type}>;`);
    this.probes.push({ file: this.#path(ROUTE_PROBES), line: this.#lines.length });
    return this.probes.length - 1;
  }

  /** Adds a probe inside a generated file. */
  position(file: string, line: number, column: number): number {
    this.probes.push({ file: this.#path(file), line, column });
    return this.probes.length - 1;
  }

  /** Renders the type-level probes, when there are any. */
  finish(): void {
    if (this.#modules > 0) this.files.set(ROUTE_PROBES, `${this.#lines.join("\n")}\n`);
  }

  #path(file: string): string {
    return `${this.directory.replaceAll("\\", "/")}/${file}`;
  }
}

/**
 * Names a source file from another directory, with the extension its import takes.
 * @param directory - Directory of the importing file.
 * @param file - Absolute imported source or declaration file.
 * @returns Relative module specifier.
 */
export function specifier(directory: string, file: string): string {
  const path = relative(directory, file)
    .replaceAll("\\", "/")
    .replace(/(?:\.d)?\.([cm]?)tsx?$/u, ".$1js");
  return path.startsWith(".") ? path : `./${path}`;
}
