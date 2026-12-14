/**
 * Starts TypeScript 5.9's language service over the names fixture (`names/`) with RelKit's editor
 * plugin in front of it, the way tsserver loads the plugin. Files can be replaced or added in
 * memory, and modification times set, so a test can rename, edit and date files without touching
 * the fixture on disk. The plugin is the source module unless a test passes another build of it,
 * and a test can put the plugin over a host service of its own.
 */
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import type * as TypeScript from "typescript";
import initialize from "../../packages/cli/src/editor.js";

const root = resolve(import.meta.dir, "../..");

/** Absolute path of the names fixture, the project root the plugin reads. */
export const NAMES = join(import.meta.dir, "names");

/** The language service with and without the plugin, over one in-memory overlay. */
export interface NamesEditor {
  readonly ts: typeof TypeScript;
  /** The plugin's proxy. */
  readonly plugin: TypeScript.LanguageService;
  /** The host's own service, without the plugin. */
  readonly host: TypeScript.LanguageService;
  /** The current text of a file: the overlay's, else the fixture's. */
  read(file: string): string;
  /** Replaces or adds a file in memory; `undefined` removes it. */
  write(file: string, text: string | undefined): void;
  /** Drops a file's in-memory text, so the fixture's own applies again. */
  restore(file: string): void;
  /** Sets the modification time a file reports. */
  date(file: string, time: Date): void;
  /** The plugin over another host service on the same files, logging to `logs`. */
  pluginOver(service: TypeScript.LanguageService, logs: string[]): TypeScript.LanguageService;
}

/** The plugin's factory: the source module, or the built bundle. */
export type EditorPlugin = typeof initialize;

/**
 * Starts the editor over the names fixture.
 * @param plugin - The plugin's factory; the source module by default.
 * @returns The plugin and the host service, sharing one overlay.
 */
export function startNamesEditor(plugin: EditorPlugin = initialize): NamesEditor {
  const ts = createRequire(join(root, "apps/docs/package.json"))("typescript") as typeof TypeScript;
  const system = ts.sys;
  const project = join(NAMES, "tsconfig.json");
  const parsed = ts.getParsedCommandLineOfConfigFile(
    project,
    {},
    { ...system, onUnRecoverableConfigFileDiagnostic: () => undefined },
  );
  if (parsed === undefined) throw new Error(`Cannot read ${project}`);
  const overlay = new Map<string, string | undefined>();
  const times = new Map<string, Date>();
  let version = 0;
  const read = (file: string) => (overlay.has(file) ? overlay.get(file) : system.readFile(file));
  const exists = (file: string) =>
    overlay.has(file) ? overlay.get(file) !== undefined : system.fileExists(file);
  const host: TypeScript.LanguageServiceHost = {
    getScriptFileNames: () =>
      [...new Set([...parsed.fileNames, ...overlay.keys()])].filter((file) => exists(file)),
    getScriptVersion: () => String(version),
    getScriptSnapshot: (file) => {
      const text = read(file);
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
    },
    getCurrentDirectory: () => NAMES,
    getCompilationSettings: () => parsed.options,
    getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
    fileExists: exists,
    readFile: read,
    readDirectory: system.readDirectory,
    directoryExists: system.directoryExists,
    getDirectories: system.getDirectories,
    ...(system.realpath === undefined ? {} : { realpath: system.realpath }),
  };
  const service = ts.createLanguageService(host);
  const serverHost = { ...system, getModifiedTime: (file: string) => times.get(file) };
  const create = (languageService: TypeScript.LanguageService, logs: string[]) =>
    plugin({ typescript: ts as never }).create({
      languageService,
      languageServiceHost: host,
      serverHost,
      project: { projectService: { logger: { info: (message: string) => logs.push(message) } } },
      config: {},
    } as never);
  return {
    ts,
    plugin: create(service, []),
    host: service,
    pluginOver: create,
    read: (file) => {
      const text = read(file);
      if (text === undefined) throw new Error(`Cannot read ${file}`);
      return text;
    },
    write: (file, text) => {
      overlay.set(file, text);
      version += 1;
    },
    restore: (file) => {
      overlay.delete(file);
      version += 1;
    },
    date: (file, time) => void times.set(file, time),
  };
}

/** Absolute path of a fixture file. */
export const fixture = (path: string) => join(NAMES, path);
