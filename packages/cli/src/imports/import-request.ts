/**
 * Reads `relkit add service [<name>] --from <package>` (design D23, Labs) into one import request,
 * after `cli-command-add.ts` has parsed and serialized the flags. It reuses the add parser for the
 * shared flags and rejects the combinations an import cannot run, before anything is read or
 * written. A malformed value fails with `RELKIT_ADD_USAGE`, thrown as the add parser throws it.
 */
import { many, one, parseAddArguments, usage } from "../scaffolding/add-options-parser.js";

/**
 * The requirement flags, by requirement kind of the contract.
 * @experimental
 */
export const REQUIREMENT_FLAGS = {
  database: "database",
  cache: "cache",
  storage: "storage",
  jobs: "jobs",
  events: "events",
  email: "email",
  model: "model",
} as const satisfies Readonly<Record<string, string>>;

/**
 * One suggested middleware the command line asks to mount, with its path when given.
 * @experimental
 */
export interface MiddlewareChoice {
  /** The middleware's word in the package, such as `verifySignature`. */
  readonly word: string;
  /** The path to mount it at; the suggested path when absent. */
  readonly path?: string;
}

/**
 * What `relkit add service --from` was asked to do.
 * @experimental
 */
export interface ImportRequest {
  /** The application's root. */
  readonly projectRoot: string;
  /** The service folder, such as `payments`; absent with `--all`. */
  readonly folder?: string;
  /** The package to import from. */
  readonly from: string;
  /** The export to import, for a package with several. */
  readonly exportName?: string;
  /** Import every export into a folder named after it. */
  readonly all: boolean;
  /** Bring an existing import up to date. */
  readonly update: boolean;
  /** Rename existing unprefixed tables in the migration (design D15). */
  readonly adoptTables: boolean;
  /** The entry each requirement kind uses, by kind, as the flags give it. */
  readonly entries: Readonly<Record<string, string>>;
  /** Props as `key=value` text, by key. */
  readonly props: Readonly<Record<string, string>>;
  /** The suggested middleware to mount. */
  readonly middleware: readonly MiddlewareChoice[];
  /** The prefix of the suggested routes; empty for `/<name>`; absent when not asked. */
  readonly routes?: string;
  /** Mount no suggested middleware. */
  readonly noMiddleware: boolean;
  /** Write no suggested routes. */
  readonly noRoutes: boolean;
  /** Mount every suggestion at its default. */
  readonly yes: boolean;
}

/**
 * Parses an import's arguments.
 * @param args - The add arguments, kind first.
 * @param cwd - The working directory, which `--project-root` is resolved against.
 * @returns The request.
 * @throws AddScaffoldError `RELKIT_ADD_USAGE` for a flag an import does not take or a bad value.
 * @experimental
 */
export function importRequestOf(args: readonly string[], cwd: string): ImportRequest {
  const parsed = parseAddArguments(args, cwd);
  const { values, flags } = parsed;
  for (const flag of ["full", "include", "service", "create-service", "internal"])
    if (flags.has(flag) || values.has(flag)) usage(`--${flag} cannot be combined with --from.`);
  if ((one(values, "from") ?? "").trim() === "")
    usage("--from takes a package name, as in --from @acme/moyasar.");
  const all = flags.has("all");
  const update = flags.has("update");
  const exportName = one(values, "export");
  if (all && parsed.positional !== undefined)
    usage("--all imports each export into a folder named after it; leave out the name.");
  if (all && (exportName !== undefined || update))
    usage("--all cannot be combined with --export or --update.");
  if (!all && parsed.positional === undefined)
    usage("Name the service folder, as in relkit add service payments --from <package>.");
  const routes = one(values, "routes");
  if (routes !== undefined && routes !== "" && !routes.startsWith("/"))
    usage(`--routes takes a prefix that starts with /, such as /pay; got ${routes}.`);
  if (routes !== undefined && flags.has("no-routes"))
    usage("--routes and --no-routes are exclusive.");
  const middleware = many(values, "middleware").map(middlewareChoice);
  if (middleware.length > 0 && flags.has("no-middleware"))
    usage("--middleware and --no-middleware are exclusive.");
  const entries: Record<string, string> = {};
  for (const [kind, flag] of Object.entries(REQUIREMENT_FLAGS)) {
    const value = one(values, flag);
    if (value !== undefined) entries[kind] = value;
  }
  return Object.freeze({
    projectRoot: parsed.projectRoot,
    ...(parsed.positional === undefined ? {} : { folder: folderName(parsed.positional) }),
    from: one(values, "from")!,
    ...(exportName === undefined ? {} : { exportName }),
    all,
    update,
    adoptTables: flags.has("adopt-tables"),
    entries: Object.freeze(entries),
    props: Object.freeze(Object.fromEntries(many(values, "prop").map(propPair))),
    middleware: Object.freeze(middleware),
    ...(routes === undefined ? {} : { routes }),
    noMiddleware: flags.has("no-middleware"),
    noRoutes: flags.has("no-routes"),
    yes: flags.has("yes"),
  });
}

/**
 * Checks a service folder name: kebab-case, as the grouped layout names folders.
 * @param value - The name given.
 * @returns The name.
 * @throws AddScaffoldError `RELKIT_ADD_USAGE` for any other name.
 */
function folderName(value: string): string {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(value))
    usage(`A service folder name is kebab-case, such as payments or payments-eu; got ${value}.`);
  return value;
}

/**
 * Splits one `--prop key=value`.
 * @param value - The flag's value.
 * @returns The key and the value text.
 */
function propPair(value: string): readonly [string, string] {
  const split = value.indexOf("=");
  if (split <= 0) usage(`--prop takes key=value, such as callbackUrl=https://…; got ${value}.`);
  return [value.slice(0, split), value.slice(split + 1)];
}

/**
 * Splits one `--middleware <word>[=<path>]`.
 * @param value - The flag's value.
 * @returns The word and, when given, the path.
 */
function middlewareChoice(value: string): MiddlewareChoice {
  const split = value.indexOf("=");
  if (split === 0 || split === value.length - 1)
    usage(`--middleware takes <word> or <word>=<path>; got ${value}.`);
  return split < 0
    ? { word: value }
    : { word: value.slice(0, split), path: value.slice(split + 1) };
}
