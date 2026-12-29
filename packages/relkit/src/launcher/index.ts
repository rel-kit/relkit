/** Lightweight launcher: create directly, or execute the compatible project-owned CLI. */

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import manifest from "../../package.json" with { type: "json" };
import { outputForm, printFailure } from "../diagnostics/failure-printer/index.js";
import { causeOf, failureOf, systemFailure } from "../diagnostics/failure/index.js";
import { decodeCliManifest, declaresProjectCli } from "./cli-manifest.js";
import type { CliManifest } from "./index.types.js";
import { launchBun } from "./launch-bun.js";
import { LauncherError } from "./launcher-error.js";
import { installCommands } from "./package-manager.js";

const CLI_REQUIRED = "RELKIT_PROJECT_CLI_REQUIRED";

/** Launches one selected entry on Bun or Node (see `launch-bun.ts`), preserving the child's terminal output.
 * @param argv - Original launcher arguments.
 * @param cwd - Caller-owned working directory.
 * @returns The selected command's exit status.
 */
export async function main(
  argv: readonly string[] = process.argv.slice(2),
  cwd = process.cwd(),
): Promise<number> {
  try {
    if (argv[0] === "--version" || argv[0] === "-v") {
      process.stdout.write(manifest.version + "\n");
      return 0;
    }
    if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h") {
      process.stdout.write(
        "Usage: relkit create <name> [options]\n       relkit <project-command> [options] (requires the project @relkit/cli)\n",
      );
      return 0;
    }
    // The flags every command shares may come before it.
    const at = argv.findIndex((argument) => argument !== "--json" && argument !== "--verbose");
    if (argv[at] === "create") {
      const args = argv.filter((_argument, index) => index !== at);
      const creator = installedCreator();
      return creator === undefined
        ? await launchBun({ runPackage: `create-relkit@${manifest.version}` }, args, cwd)
        : await launchBun(creator, args, cwd);
    }
    return await launchBun(resolveProjectCli(selectedProjectRoot(argv, cwd)), argv, cwd);
  } catch (cause) {
    report(cause, argv);
    return 1;
  }
}

/** Prints why no command was started, as the CLI prints its failures.
 * @typeParam Cause - The caught value, narrowed by the reader of failures.
 * @param cause - What went wrong.
 * @param argv - Original launcher arguments, which choose the form.
 */
function report<Cause>(cause: Cause, argv: readonly string[]): void {
  const form = outputForm(argv, { stream: process.stderr, environment: process.env });
  const failure =
    failureOf(cause) ?? systemFailure(cause) ?? causeOf(cause, "RELKIT_INTERNAL_ERROR");
  const { stream, lines } = printFailure({ outcome: "No command was run.", ...failure }, form);
  process[stream].write(`${lines.join("\n")}\n`);
}

/** Finds an installed creator without making it a dependency of production installs.
 * @returns The installed `create-relkit` executable, or undefined so the package runner fetches the matching release.
 */
function installedCreator(): string | undefined {
  try {
    return fileURLToPath(import.meta.resolve("create-relkit/cli"));
  } catch {
    return undefined;
  }
}

/**
 * Selects CLI ownership from the documented option without changing forwarded arguments.
 * @param argv - Original arguments; operands after the delimiter remain uninterpreted.
 * @param cwd - Original launch directory used to resolve a relative explicit root.
 * @returns Explicit application directory or the unchanged default launch directory.
 */
function selectedProjectRoot(argv: readonly string[], cwd: string): string {
  const delimiter = argv.indexOf("--");
  const { values } = parseArgs({
    args: [...(delimiter < 0 ? argv : argv.slice(0, delimiter))],
    options: { "project-root": { type: "string" } },
    strict: false,
    allowPositionals: true,
  });
  const selected = values["project-root"];
  return typeof selected === "string" ? resolve(cwd, selected) : cwd;
}

/** Resolves only the installed CLI declared by the nearest project manifest.
 * @param cwd - Existing project directory.
 * @returns The compatible CLI executable without invoking a package manager.
 */
export function resolveProjectCli(cwd: string): string {
  const root = projectRoot(cwd);
  const project = readManifest(join(root, "package.json"));
  const commands = installCommands(project, (name) => existsSync(join(root, name)));
  if (!declaresProjectCli(project)) {
    throw new LauncherError({
      code: CLI_REQUIRED,
      message: "This project does not declare @relkit/cli.",
      fix: {
        text: "Add it to the project's development dependencies:",
        command: `${commands.addDev} @relkit/cli@${manifest.version}`,
      },
    });
  }

  for (let directory = root; ; directory = dirname(directory)) {
    const candidate = join(directory, "node_modules/@relkit/cli/package.json");
    let cli: CliManifest;
    try {
      cli = decodeCliManifest(readManifest(candidate));
    } catch (cause) {
      if (isMissing(cause)) {
        if (dirname(directory) !== directory) continue;
        break;
      }
      throw cause;
    }
    return validateCliEntry(candidate, cli);
  }

  throw new LauncherError({
    code: CLI_REQUIRED,
    message: "This project declares @relkit/cli, but it is not installed.",
    fix: { text: "Install the project's packages:", command: commands.install },
  });
}

function projectRoot(cwd: string): string {
  for (let root = resolve(cwd); ; root = dirname(root)) {
    try {
      readFileSync(join(root, "package.json"));
      return root;
    } catch (cause) {
      if (!isMissing(cause)) throw cause;
    }
    if (dirname(root) === root)
      throw new LauncherError({
        code: "RELKIT_PROJECT_REQUIRED",
        message: "No package.json was found in this folder or its parents.",
      });
  }
}
/** Distinguishes absent local entries from malformed metadata and other filesystem failures.
 * @typeParam Cause - Original caught failure, retained until its native Error shape is checked.
 * @param cause - Failure raised while locating a local manifest.
 * @returns Whether directory ascent may continue for an absent path.
 */
function isMissing<Cause>(cause: Cause): boolean {
  return cause instanceof Error && "code" in cause && cause.code === "ENOENT";
}

/** Checks installed identity and confines the executable to its physical package.
 * @param candidate - Selected project-local package manifest.
 * @param cli - Parsed installed CLI metadata.
 * @returns The physical compatible executable, or an actionable rejection.
 */
function validateCliEntry(candidate: string, cli: CliManifest): string {
  if (cli.name !== "@relkit/cli" || cli.version !== manifest.version)
    throw new LauncherError({
      code: "RELKIT_PROJECT_CLI_VERSION",
      message: `relkit is ${manifest.version}, but the project's @relkit/cli is ${cli.version ?? "unreadable"}.`,
      found: cli.version ?? "unreadable",
      expected: manifest.version,
    });
  if (typeof cli.bin?.relkit !== "string")
    throw invalidCli("The installed @relkit/cli has no relkit executable.");
  const owner = dirname(realpathSync(candidate));
  const entry = realpathSync(resolve(owner, cli.bin.relkit));
  const local = relative(owner, entry);
  if (
    local === ".." ||
    local.startsWith("../") ||
    isAbsolute(local) ||
    dirname(entry) === dirname(fileURLToPath(import.meta.url))
  )
    throw invalidCli("The relkit executable of the installed @relkit/cli is outside its package.");
  return entry;
}

function invalidCli(message: string): LauncherError {
  return new LauncherError({ code: "RELKIT_PROJECT_CLI_INVALID", message });
}

/** Reads a `package.json`, naming the file when it is not JSON. */
function readManifest(path: string): unknown {
  const text = readFileSync(path, "utf8");
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new LauncherError(
      {
        code: "RELKIT_PROJECT_MANIFEST_INVALID",
        message: `${path} is not valid JSON.`,
        where: { file: path },
        causes: [causeOf(cause, "RELKIT_PROJECT_MANIFEST_INVALID")],
      },
      { cause },
    );
  }
}
