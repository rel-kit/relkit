/**
 * The application's own TypeScript compiler, run as a separate process. `relkit check` and the
 * `relkit dev` watch both use it, so the application's TypeScript version (5.9's `tsc`, 7's
 * native `tsc`, or `tsgo` from `@typescript/native-preview`) decides every type error and RelKit
 * never loads the application's compiler API in-process.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Effect, Exit } from "effect";
import type { RuntimeSubprocess } from "relkit/runtime";
import { runtime } from "../runtime/index.js";
import { stopProcessTree } from "../dev-reload/watch-process.js";
import { parseCompilerOutput } from "./typescript-compiler-output.js";
import type { CompilerRun } from "./typescript-compiler.types.js";
export type { CompilerOutputDiagnostic, CompilerRun } from "./typescript-compiler.types.js";

/**
 * Finds the project's compiler executable.
 * @param projectRoot - Application root; resolution walks up from it like an import would.
 * @returns The command that starts the compiler without arguments, or undefined when the project
 * installs neither `@typescript/native-preview` nor `typescript`.
 * @remarks TypeScript 7's package `exports` hide `typescript/bin/tsc`, so the executable is read
 * from the exported `package.json` instead of resolved as a module.
 */
export function projectCompilerCommand(projectRoot: string): readonly string[] | undefined {
  const tsgo = nativeCompiler(projectRoot);
  return tsgo === undefined ? launchedCompilerCommand(projectRoot) : [tsgo];
}

/**
 * Finds the same compiler as a JavaScript launcher that the CLI's own runtime starts.
 * @param projectRoot - Application root.
 * @returns The runtime and the launcher, or undefined when the project's compiler has none.
 */
export function launchedCompilerCommand(
  projectRoot: string,
): readonly [string, string] | undefined {
  const compilers = [
    ["@typescript/native-preview", "tsgo"],
    ["typescript", "tsc"],
  ] as const;
  for (const [name, bin] of compilers) {
    const executable = packageExecutable(projectRoot, name, bin);
    if (executable !== undefined) return [process.execPath, executable];
    // A linked `tsgo` decides the errors; another compiler must not replace it.
    if (bin === "tsgo" && nativeCompiler(projectRoot) !== undefined) return undefined;
  }
  return undefined;
}

/** The `tsgo` a package manager linked into the project. */
function nativeCompiler(projectRoot: string): string | undefined {
  const tsgo = join(projectRoot, "node_modules/.bin/tsgo");
  return existsSync(tsgo) ? tsgo : undefined;
}

/**
 * Resolves one package's declared executable.
 * @param projectRoot - Resolution start.
 * @param name - Package name.
 * @param bin - Executable name in the package's `bin` map.
 * @returns Absolute executable path, or undefined when the package or executable is absent.
 */
function packageExecutable(projectRoot: string, name: string, bin: string): string | undefined {
  try {
    const manifestPath = runtime.modules.resolve(`${name}/package.json`, projectRoot);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      readonly bin?: string | Readonly<Record<string, string>>;
    };
    const entry = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[bin];
    if (entry === undefined) return undefined;
    const executable = join(dirname(manifestPath), entry);
    return existsSync(executable) ? executable : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Type-checks one configuration with the project's compiler and parses its diagnostics.
 * @param projectRoot - Working directory; reported paths are relative to it.
 * @param configPath - `tsconfig.json` (or a generated wrapper) passed with `-p`.
 * @param incremental - Flags that keep the compiler's state between runs, or none.
 * @returns The compiler's diagnostics, or why it could not run.
 */
export const runProjectCompilerEffect = Effect.fn("Compiler.runProjectCompiler")(function* (
  projectRoot: string,
  configPath: string,
  incremental: readonly string[] = [],
) {
  const command = projectCompilerCommand(projectRoot);
  if (command === undefined) return { kind: "unavailable" } satisfies CompilerRun;
  // An interrupted run, such as a build whose bundler failed beside it, stops the compiler and
  // what it started: `typescript` 7's `tsc` is a launcher of a native compiler that would
  // otherwise go on and write its state file.
  return yield* Effect.acquireUseRelease(
    Effect.sync(() =>
      spawnCompiler(projectRoot, [...command, ...compilerArguments(configPath, incremental)]),
    ),
    (child) =>
      typeof child === "string"
        ? Effect.succeed<CompilerRun>({ kind: "failed", exitCode: -1, output: child })
        : Effect.promise(() => compilerOutcome(child)),
    (child, exit) =>
      typeof child !== "string" && Exit.isFailure(exit)
        ? Effect.promise(() => stopProcessTree(child))
        : Effect.void,
  );
});

/**
 * Starts the compiler as the leader of its own process group.
 * @param projectRoot - Working directory.
 * @param args - Command line.
 * @returns The running compiler, or why it could not start.
 */
function spawnCompiler(projectRoot: string, args: readonly string[]): RuntimeSubprocess | string {
  try {
    return runtime.processes.spawn(args, {
      cwd: projectRoot,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, NO_COLOR: "1" },
      processGroup: true,
    });
  } catch (cause) {
    return String(cause);
  }
}

/**
 * Reads a compiler process to its end.
 * @param child - Running compiler.
 * @returns The compiler's diagnostics, or why it could not run.
 */
async function compilerOutcome(child: RuntimeSubprocess): Promise<CompilerRun> {
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    return compilerRun(stdout, stderr, exitCode);
  } catch (cause) {
    return { kind: "failed", exitCode: -1, output: String(cause) };
  }
}

/**
 * Arguments that type-check one configuration and print one line per diagnostic.
 * @param configPath - Configuration passed with `-p`.
 * @param incremental - Flags that keep the compiler's state between runs (design D10), or none.
 * @returns Compiler arguments.
 */
export function compilerArguments(
  configPath: string,
  incremental: readonly string[] = [],
): readonly string[] {
  return ["-p", configPath, "--noEmit", ...incremental, "--pretty", "false"];
}

/**
 * Reads the outcome of a finished compiler process.
 * @param stdout - Complete standard output.
 * @param stderr - Complete standard error.
 * @param exitCode - Exit status.
 * @returns The compiler's diagnostics, or why it could not run.
 */
export function compilerRun(stdout: string, stderr: string, exitCode: number): CompilerRun {
  const diagnostics = parseCompilerOutput(stdout);
  // tsc exits 1 or 2 when it reported diagnostics; anything else is a failure to run.
  if (exitCode !== 0 && diagnostics.length === 0)
    return { kind: "failed", exitCode, output: `${stdout}${stderr}`.trim() };
  return { kind: "checked", diagnostics };
}
