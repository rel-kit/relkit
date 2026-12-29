/** Validates and normalizes pure creation options before selecting templates, destinations and optional installation or Git initialization. */

import { createParsingState, applyCreateBoolean, readValue, choice } from "./options-parser.js";
import { PACKAGE_MANAGERS, type PackageManagerName } from "./package-manager.js";
/** Templates supported by explicit --template selection. */
export const CREATE_TEMPLATES = ["minimal", "api", "agent", "fullstack", "tasks"] as const;
/** Supported template selected by an explicit creation flag. */
export type CreateTemplate = (typeof CREATE_TEMPLATES)[number];
/** The package template `--export` selects instead of `--template` (Labs). */
export const PACKAGE_TEMPLATE = "package";
/** Any template a creation copies: one `--template` offers, or the Labs package template of `--export`. */
export type CreateProjectTemplate = CreateTemplate | typeof PACKAGE_TEMPLATE;
/** Minimal local defaults applied before explicit create flags are parsed. */
export const CREATE_OPTION_DEFAULTS = Object.freeze({
  template: "minimal" as CreateTemplate,
  install: true as boolean,
  git: true as boolean,
  examples: true as boolean,
  agents: true as boolean,
  forceEmptyDirectory: false as boolean,
  strict: false as boolean,
  json: false as boolean,
});
/** Normalized creation flags preserving an omitted directory field. */
export interface CreateOptions {
  readonly name: string;
  /** `--template`, or `package` with `--export`. */
  readonly template: CreateProjectTemplate;
  readonly install: boolean;
  readonly git: boolean;
  readonly examples: boolean;
  /** Writes the RelKit block into `AGENTS.md`; `--no-agents` sets it to false. Omitted means true. */
  readonly agents?: boolean;
  readonly directory?: string;
  readonly forceEmptyDirectory: boolean;
  /**
   * `--package-manager`; when omitted, the manager that invoked the creator is used, else Bun
   * under Bun and npm under Node.
   */
  readonly packageManager?: PackageManagerName;
  /** Refuses combinations without current CI evidence instead of warning. */
  readonly strict?: boolean;
  readonly json: boolean;
}
/** Additional JSON output policy used while parsing creation flags. */
export interface CreateOptionsContext {
  readonly json?: boolean;
}
/** Public creation-flag usage failure with the stable RELKIT_CREATE_USAGE code. */
export class CreateOptionsError extends Error {
  /**
   * Stable usage code reported by CreateOptionsError.
   */
  readonly code = "RELKIT_CREATE_USAGE" as const;
  /**
   * Creates the public create-option usage failure.
   * @param message - User-facing diagnostic or prompt text.
   * @returns The canonical CreateOptionsError instance.
   */
  constructor(message: string) {
    super(message);
    this.name = "CreateOptionsError";
  }
}
/**
 * Parses non-interactive create flags and applies the defaults.
 * @param args - Literal flag and positional arguments.
 * @param context - Optional JSON output policy applied before argument parsing.
 * @returns Validated creation flags using minimal defaults and preserving an omitted directory field.
 */
export function normalizeCreateOptions(
  args: readonly string[],
  context: CreateOptionsContext = {},
): CreateOptions {
  const state = createParsingState(context);
  let templateFlag = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (applyCreateBoolean(argument, state)) continue;
    else if (argument === "--template" || argument.startsWith("--template=")) {
      const option = readValue(args, index, argument, "--template");
      index = option.index;
      state.template = choice(option.value, "--template", CREATE_TEMPLATES);
      templateFlag = true;
    } else if (argument === "--package-manager" || argument.startsWith("--package-manager=")) {
      const option = readValue(args, index, argument, "--package-manager");
      index = option.index;
      state.packageManager = choice(option.value, "--package-manager", PACKAGE_MANAGERS);
    } else if (argument === "--directory" || argument.startsWith("--directory=")) {
      const option = readValue(args, index, argument, "--directory");
      index = option.index;
      state.directory = option.value;
    } else if (argument.startsWith("-")) {
      throw new CreateOptionsError(`Unknown create option: ${argument}`);
    } else if (state.name === undefined) state.name = argument;
    else throw new CreateOptionsError("Only one project name is allowed.");
  }
  if (state.name === undefined)
    throw new CreateOptionsError("The project needs a name, such as `my-app`.");
  if (state.export && templateFlag)
    throw new CreateOptionsError("--export and --template are exclusive.");
  return Object.freeze({
    name: state.name,
    template: state.export ? PACKAGE_TEMPLATE : state.template,
    install: state.install,
    git: state.git,
    examples: state.examples,
    ...(state.agents ? {} : { agents: false }),
    ...(state.directory === undefined ? {} : { directory: state.directory }),
    forceEmptyDirectory: state.forceEmptyDirectory,
    ...(state.packageManager === undefined ? {} : { packageManager: state.packageManager }),
    ...(state.strict ? { strict: true } : {}),
    json: state.json,
  });
}
