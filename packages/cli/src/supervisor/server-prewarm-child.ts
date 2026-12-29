/**
 * The development server process started before its generation exists (design D9, task 4.7 of
 * `fast-start-and-build`). It imports the framework modules the last generation's entry imported,
 * then the application modules of the last checked manifest, and reports the size and modification
 * time each application file had when it was imported, for the CLI to compare after its check.
 * Then it waits: the first candidate's entry and environment come over IPC, and from then on the
 * process is that candidate, as if it had been started with the entry.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { join, sep } from "node:path";
import { installProjectHandlers } from "../edge-failure.js";
import { fileStamp, manifestModules } from "./server-prewarm-files.js";

/** How far a file system's clock may trail this process's when telling a file was saved. */
const CLOCK_MARGIN_MS = 50;

interface PrewarmStart {
  readonly relkitPrewarmStart: { readonly entry: string; readonly env: Record<string, string> };
}

// Until a candidate takes this process; from then on the application handles its own errors.
const removeFailureHandlers = installProjectHandlers();
// Missing or broken modules are the candidate's to report; the warm-up only saves their load.
const preload = process.argv[2];
const manifest = process.argv[3];
const warmed: Promise<void> = (async () => {
  if (preload !== undefined) await import(pathToFileURL(preload).href).catch(() => undefined);
  if (manifest === undefined) return;
  const env = { ...process.env } as Record<string, string>;
  const real = process.env;
  const read = new Set<string>();
  // Records the variables the application reads while it is imported; listing them reads all.
  process.env = new Proxy(real, {
    get: (target, name) => {
      if (typeof name === "string") read.add(name);
      return Reflect.get(target, name);
    },
    has: (target, name) => {
      if (typeof name === "string") read.add(name);
      return Reflect.has(target, name);
    },
    // `Object.hasOwn` and `hasOwnProperty` ask for the descriptor.
    getOwnPropertyDescriptor: (target, name) => {
      if (typeof name === "string") read.add(name);
      return Reflect.getOwnPropertyDescriptor(target, name);
    },
    ownKeys: (target) => {
      read.add("*");
      return Reflect.ownKeys(target);
    },
  });
  const stamps: Record<string, string> = {};
  const importing = Date.now();
  for (const file of manifestModules(process.cwd(), manifest)) {
    // Stamped before the import: a save after the stamp makes the CLI drop this process.
    stamps[file] = fileStamp(process.cwd(), file);
    // A failed module stays failed in this process, and the registry does not list what broke it.
    await import(pathToFileURL(file).href).catch(() => (stamps[file] = "failed to load"));
  }
  process.env = real;
  // The other project files the imports loaded: helpers, schemas, platform and configuration.
  for (const file of loadedProjectFiles(process.cwd()))
    stamps[file] ??= loadedStamp(file, importing);

  process.send?.({ relkitPrewarmImported: { stamps, env, read: [...read] } });
})();

/**
 * Lists the files of the project this process has loaded, dependencies and generated files aside.
 * @param root - Project root.
 * @returns Absolute paths.
 */
function loadedProjectFiles(root: string): readonly string[] {
  // Bun lists ES modules here too.
  return Object.keys(createRequire(import.meta.url).cache).filter(
    (file) =>
      file.startsWith(`${root}${sep}`) &&
      !file.includes(`${sep}node_modules${sep}`) &&
      !file.startsWith(join(root, ".relkit") + sep),
  );
}

/**
 * Stamps a file loaded during the imports; one modified while they ran never matches.
 * @param file - Absolute path.
 * @param importing - When the imports began, in epoch milliseconds.
 * @returns The stamp.
 */
function loadedStamp(file: string, importing: number): string {
  const stamp = fileStamp(process.cwd(), file);
  const modified = Number(stamp.split(":")[0]);
  return Number.isFinite(modified) && modified < importing - CLOCK_MARGIN_MS
    ? stamp
    : "changed while imported";
}

/** Leaves the process when the CLI is gone before it sent a candidate. */
const abandon = () => process.exit(0);
process.on("disconnect", abandon);

/**
 * Replaces this process's environment.
 * @param env - The new variables.
 */
function setEnvironment(env: Record<string, string>): void {
  for (const name of Object.keys(process.env)) delete process.env[name];
  Object.assign(process.env, env);
}

/**
 * Takes the candidate's start message and becomes the candidate.
 * @param message - IPC message from the CLI.
 */
function start(message: unknown): void {
  if (typeof message !== "object" || message === null || !("relkitPrewarmStart" in message)) return;
  process.off("message", start);
  process.off("disconnect", abandon);
  removeFailureHandlers();
  const { entry, env } = (message as PrewarmStart).relkitPrewarmStart;
  void warmed.then(async () => {
    setEnvironment(env);
    const module = (await import(pathToFileURL(entry).href)) as {
      readonly activateRelkitApplication?: () => Promise<void>;
    };
    await module.activateRelkitApplication?.();
  });
}
process.on("message", start);
