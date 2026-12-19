/**
 * Runs `relkit service diff` and `relkit service info` (design D28 and D29, Labs). Both read
 * contracts, from the installed package, the package's own build or the project's registry, and
 * print them. Neither installs, writes or adds anything; `diff` exits 0 whatever it finds.
 */
import { resolve } from "node:path";
import { Effect, Option } from "effect";
import { cliValidation } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { CLI_EXIT_CODES, fail, type CliCommandContext } from "../main-support.js";
import { diffContracts } from "../imports/contract-diff.js";
import { applicationGraphEffect, importBindings, memberUsage } from "../imports/import-graph.js";
import { installedContractsEffect } from "../imports/installed-contract.js";
import { registryContractsEffect } from "../imports/registry-client.js";
import {
  importTargetEffect,
  SERVICE_UNKNOWN,
  serviceTargetEffect,
} from "../imports/service-target.js";
import { formatDiff, formatInfo } from "./service-format.js";

/** The usage of the group, printed with `RELKIT_SERVICE_USAGE`. */
const USAGE =
  "Usage: relkit service diff <name> --to <version> | relkit service info <package>[@<version>] [--project-root <path>]";

/**
 * Runs one `relkit service` command.
 * @param args - `diff <name> --to <version>` or `info <target>`, with an optional `--project-root`.
 * @param context - Working directory and reporter.
 * @returns The success exit code. Requires the file system and HTTP services.
 * @experimental
 */
export const runServiceEffect = Effect.fn("Cli.service")(
  function* (args: readonly string[], context: CliCommandContext) {
    const parsed = yield* cliValidation(() => parse(args, context.cwd ?? process.cwd()));
    if (parsed.command === "diff") yield* diffEffect(parsed.root, parsed.name, parsed.to, context);
    else yield* infoEffect(parsed.root, parsed.name, context);
    return CLI_EXIT_CODES.success;
  },
  (effect, _args: readonly string[], _context: CliCommandContext) =>
    observeCli("service.command", effect),
);

/** Compares a local contract with a version's contract from the registry. */
const diffEffect = Effect.fn("Cli.service.diff")(function* (
  root: string,
  name: string,
  to: string,
  context: CliCommandContext,
) {
  const target = yield* serviceTargetEffect(root, name);
  const next = yield* registryContractsEffect(root, target.packageName, to);
  const maybeGraph =
    target.mode === "import" ? yield* applicationGraphEffect(root) : Option.none<never>();
  const usedBy = Option.match(maybeGraph, {
    onNone: () => () => [],
    onSome: (value) => memberUsage(value, target.service),
  });
  const diff = diffContracts(target.contracts[target.exportName], next[target.exportName], {
    usedBy,
    entitiesInUse: target.mode === "import",
  });
  const title = `${name}: ${target.packageName} ${target.version} → ${to}`;
  const note =
    target.mode === "import" && Option.isNone(maybeGraph)
      ? "Run relkit check to see which of your functions use a removed member."
      : undefined;
  context.reporter.output(
    { ok: true, service: name, package: target.packageName, from: target.version, to, ...diff },
    formatDiff(title, diff, note),
  );
});

/** Prints a package's contracts, with an import's bindings. */
const infoEffect = Effect.fn("Cli.service.info")(function* (
  root: string,
  name: string,
  context: CliCommandContext,
) {
  const at = name.lastIndexOf("@");
  if (at > 0) {
    const [packageName, version] = [name.slice(0, at), name.slice(at + 1)];
    const contracts = yield* registryContractsEffect(root, packageName, version);
    const heading = `${packageName} ${version}, from the registry`;
    context.reporter.output(
      { ok: true, package: packageName, version, source: "registry", contracts },
      formatInfo(heading, contracts),
    );
    return;
  }
  const maybeImport = yield* importTargetEffect(root, name);
  if (Option.isSome(maybeImport)) {
    const { packageName, version, contracts, service } = maybeImport.value;
    const maybeGraph = yield* applicationGraphEffect(root);
    const bindings = Option.match(maybeGraph, {
      onNone: () => [],
      onSome: (value) => importBindings(value, service),
    });
    context.reporter.output(
      {
        ok: true,
        import: name,
        package: packageName,
        version,
        source: "installed",
        contracts,
        bindings,
      },
      formatInfo(`${name}: ${packageName} ${version}, installed`, contracts, bindings),
    );
    return;
  }
  yield* installedInfoEffect(root, name, context);
});

/** Prints an installed package's contracts. */
const installedInfoEffect = Effect.fn("Cli.service.installed")(function* (
  root: string,
  name: string,
  context: CliCommandContext,
) {
  const maybeInstalled = yield* installedContractsEffect(root, name).pipe(
    Effect.mapError((error) => fail(SERVICE_UNKNOWN, error.message)),
  );
  if (Option.isNone(maybeInstalled))
    return yield* Effect.fail(
      fail(
        SERVICE_UNKNOWN,
        `${name} is not installed and is not an import's folder. Add a version, as ${name}@<version>, to read it from the registry.`,
      ),
    );
  const { version, contracts } = maybeInstalled.value;
  context.reporter.output(
    { ok: true, package: name, version, source: "installed", contracts },
    formatInfo(`${name} ${version}, installed`, contracts),
  );
});

/** The parser's normalized arguments. */
type Parsed =
  | { readonly command: "diff"; readonly root: string; readonly name: string; readonly to: string }
  | { readonly command: "info"; readonly root: string; readonly name: string };

/**
 * Reads the parser's normalized arguments.
 * @param args - The subcommand, its name, then `--to` and `--project-root` pairs.
 * @param cwd - Directory a relative project root resolves against.
 * @returns The command; a missing name or `--to` is a usage failure.
 */
function parse(args: readonly string[], cwd: string): Parsed {
  const [command, name, ...rest] = args;
  const value = (flag: string) => {
    const index = rest.indexOf(`--${flag}`);
    return index === -1 ? undefined : rest[index + 1];
  };
  const root = resolve(cwd, value("project-root") ?? ".");
  if (name === undefined || name === "") throw fail("RELKIT_SERVICE_USAGE", USAGE, 2);
  if (command === "info") return { command, root, name };
  const to = value("to");
  if (command !== "diff" || to === undefined || to === "")
    throw fail("RELKIT_SERVICE_USAGE", USAGE, 2);
  return { command, root, name, to };
}
