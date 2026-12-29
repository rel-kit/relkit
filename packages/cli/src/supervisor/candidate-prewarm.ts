/**
 * Starts the development server process before its generation exists (design D9, task 4.7 of
 * `fast-start-and-build`). `relkit dev` starts it as soon as the command is known, with the
 * project's `.env` files; it imports the framework modules the last generation imported, then the
 * application modules of the last checked manifest, while the CLI loads, checks and generates. It
 * reports the size and modification time of every project file its imports loaded. After the
 * check, the CLI keeps the process only if every such file is unchanged; otherwise it stops it,
 * so the server never runs a file the check did not read. The first candidate then takes it
 * instead of starting a process, and sends it its entry and environment. Without a recorded module
 * list, on Node, or once taken, candidates start as before.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Option } from "effect";
import type { RuntimeSubprocess } from "relkit/runtime";
import { runtime, scriptCommand } from "../runtime/index.js";
import { developmentEnvironmentFiles } from "../commands/dev-environment-files.js";
import { fileStamp, manifestModules } from "./server-prewarm-files.js";
import { decodePrewarmMessage, type PrewarmImported } from "./server-prewarm.schemas.js";

/** Where the framework modules of the last generation's entry are recorded. */
const PRELOAD = join(".relkit", "cache", "server-prewarm.ts");
const STATIC_IMPORT = /^import\s[^;]*?from\s+"([^"./][^"]*)"/gm;
/** How long the first candidate waits for the process's report. */
const VERIFY_WAIT_MS = 3_000;

interface Prewarmed {
  readonly projectRoot: string;
  readonly child: RuntimeSubprocess;
  /** What the process imported the application files with, once it reported it. */
  readonly imported: Promise<PrewarmImported | undefined>;
  /** Messages the process sends; the candidate replaces it. */
  receive: (message: unknown) => void;
}

let prewarmed: Prewarmed | undefined;
/** The report of the process `verifyServerPrewarm` kept. */
let verified: PrewarmImported | undefined;
/** How long `verifyServerPrewarm` last waited for the process to import. */
let waited: { readonly start: number; readonly duration: number } | undefined;

/**
 * Starts the server process for a project when an earlier start recorded its modules.
 * @param projectRoot - Absolute project root.
 */
export function startServerPrewarm(projectRoot: string): void {
  const preload = join(projectRoot, PRELOAD);
  if (prewarmed !== undefined || runtime.name !== "bun" || !existsSync(preload)) return;
  const manifest = manifestOf(projectRoot);
  // The values the first candidate gets: these files over the CLI's environment.
  const envFiles = developmentEnvironmentFiles(process.env.NODE_ENV)
    .map((name) => join(projectRoot, name))
    .filter((file) => existsSync(file));
  let report: (imported: PrewarmImported | undefined) => void = () => undefined;
  const imported = new Promise<PrewarmImported | undefined>((done) => {
    report = done;
  });
  const [bun = process.execPath, ...flags] = scriptCommand(childEntry());
  const command = [
    bun,
    ...envFiles.map((file) => `--env-file=${file}`),
    ...flags,
    preload,
    ...(existsSync(manifest) ? [manifest] : []),
  ];
  const child = runtime.processes.spawn(command, {
    cwd: projectRoot,
    env: { ...process.env },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    ipc: (message) => warm.receive(message),
  });
  const warm: Prewarmed = {
    projectRoot,
    child,
    imported,
    receive: (message) => {
      const decoded = decodePrewarmMessage(message);
      if (Option.isSome(decoded)) report(decoded.value.relkitPrewarmImported);
    },
  };
  void child.exited.then(() => report(undefined));
  prewarmed = warm;
  // An unused process ends with the CLI.
  process.once("exit", () => {
    if (prewarmed === warm) child.kill("SIGKILL");
  });
}

/**
 * Stops the process when no candidate took it: a project that did not pass its first check starts
 * none, and the open channel to the process would keep the CLI from ending.
 */
export function stopServerPrewarm(): void {
  prewarmed?.child.kill("SIGKILL");
  prewarmed = undefined;
}

/**
 * Keeps the prewarmed process only when it imported exactly the modules of the new manifest and
 * none of them changed since, so that it runs what the check read. Called after the generation.
 * @param projectRoot - Absolute project root.
 * @param signal - Cancellation of the start; the wait ends with it and the process is stopped.
 * @returns Completion; any other process is stopped.
 */
export async function verifyServerPrewarm(
  projectRoot: string,
  signal?: AbortSignal,
): Promise<void> {
  const warm = prewarmed;
  if (warm === undefined || warm.projectRoot !== projectRoot) return;
  const start = Date.now();
  let stop: () => void = () => undefined;
  // Ends after the wait, or as soon as the start is cancelled; either way the timer is cleared.
  const gave = new Promise<undefined>((done) => {
    const timer = setTimeout(() => done(undefined), VERIFY_WAIT_MS);
    const abort = () => done(undefined);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted === true) done(undefined);
    stop = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    };
  });
  const imported = await Promise.race([warm.imported, gave]).finally(() => stop());
  waited = { start, duration: Date.now() - start };
  const modules = manifestModules(projectRoot, manifestOf(projectRoot));
  // Every module of the new manifest was imported, and no file the imports loaded changed since.
  const unchanged =
    imported !== undefined &&
    modules.every((file) => Object.hasOwn(imported.stamps, file)) &&
    Object.entries(imported.stamps).every(
      ([file, stamp]) => stamp === fileStamp(projectRoot, file),
    );
  verified = unchanged ? imported : undefined;
  if (unchanged) return;
  if (prewarmed === warm) prewarmed = undefined;
  warm.child.kill("SIGKILL");
}

/**
 * Takes how long the last check of the prewarmed process waited for it to import, for `--timings`.
 * @returns Start time in epoch milliseconds and duration, once; undefined without a wait.
 */
export function takePrewarmWait():
  { readonly start: number; readonly duration: number } | undefined {
  const wait = waited;
  waited = undefined;
  return wait;
}

/**
 * Hands the prewarmed process to the first candidate of its project.
 * @param request - Absolute project root and candidate entry, the candidate's environment and
 *   IPC handler.
 * @returns The process, now running the entry, or undefined.
 */
export function takeServerPrewarm(request: {
  readonly projectRoot: string;
  readonly entry: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly receive: (child: RuntimeSubprocess, message: unknown) => void;
}): RuntimeSubprocess | undefined {
  const { projectRoot, entry, env, receive } = request;
  const warm = prewarmed;
  prewarmed = undefined;
  if (warm === undefined) return undefined;
  const defined = definedEnvironment(env);
  // Application files imported with other variables than the candidate's would hold stale values.
  if (
    warm.projectRoot !== projectRoot ||
    warm.child.exitCode !== null ||
    verified === undefined ||
    !sameReads(verified, defined)
  ) {
    warm.child.kill("SIGKILL");
    return undefined;
  }
  warm.receive = (message) => receive(warm.child, message);
  warm.child.send({ relkitPrewarmStart: { entry, env: defined } });
  return warm.child;
}

/**
 * Tells whether the application files saw the values the candidate gets. A variable the CLI adds
 * for the candidate, such as `PORT`, differs; it matters only when the imports read it.
 * @param imported - The process's report.
 * @param env - Candidate environment.
 * @returns Whether every variable read had the candidate's value.
 */
function sameReads(imported: PrewarmImported, env: Readonly<Record<string, string>>): boolean {
  const names = imported.read.includes("*")
    ? [...new Set([...Object.keys(imported.env), ...Object.keys(env)])]
    : imported.read;
  return names.every((name) => imported.env[name] === env[name]);
}

/**
 * Drops unset variables, which IPC cannot carry.
 * @param env - Environment with deletions.
 * @returns Set variables only.
 */
function definedEnvironment(
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter((pair): pair is [string, string] => pair[1] !== undefined),
  );
}

/**
 * Records the framework modules a candidate entry imports, for the next start's warm-up.
 * @param projectRoot - Absolute project root.
 * @param entry - Absolute candidate entry.
 */
export function recordServerPrewarm(projectRoot: string, entry: string): void {
  try {
    const modules = [...readFileSync(entry, "utf8").matchAll(STATIC_IMPORT)]
      .map((match) => match[1] ?? "")
      .filter((specifier) => !specifier.startsWith("node:"));
    const text = `${[...new Set(modules)].map((specifier) => `import "${specifier}";`).join("\n")}\n`;
    const file = join(projectRoot, PRELOAD);
    if (existsSync(file) && readFileSync(file, "utf8") === text) return;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  } catch {
    // The record only speeds up the next start.
  }
}

/**
 * @param projectRoot - Absolute project root.
 * @returns The generated manifest the first candidate imports.
 */
function manifestOf(projectRoot: string): string {
  return join(projectRoot, ".relkit", "generated", "runtime.manifest.ts");
}

/** @returns The warm-up script beside this module, compiled or source. */
function childEntry(): string {
  const name = import.meta.url.endsWith(".ts")
    ? "./server-prewarm-child.ts"
    : "./server-prewarm-child.js";
  return new URL(name, import.meta.url).pathname;
}
