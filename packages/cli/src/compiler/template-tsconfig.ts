/**
 * Reads what a project's `tsconfig.json` does for templates: whether it compiles JSX for React,
 * which template files it includes and whether it lists the generated `template-checks.ts`. It
 * asks TypeScript which files the configuration includes, so any pattern that covers the
 * templates passes.
 */
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "../typescript-parser.js";

/** The generated file that asserts every template against its descriptor's input. */
export const TEMPLATE_CHECKS_FILE = "template-checks.ts";

/** The template settings of a project's `tsconfig.json`. */
export interface TemplateTsconfig {
  /** Whether `jsx` is `react-jsx`. */
  readonly reactJsx: boolean;
  /** Absolute paths of every file the configuration includes, with portable separators. */
  readonly files: ReadonlySet<string>;
  /** Whether `files` lists `template-checks.ts`. */
  readonly listsChecks: boolean;
}

/**
 * Parses a project's `tsconfig.json`, following `extends`.
 * @param projectRoot - Absolute project root.
 * @param generatedDirectory - Project-relative directory of generated files.
 * @returns The settings, or undefined when the project has no `tsconfig.json`.
 */
export function readTemplateTsconfig(
  projectRoot: string,
  generatedDirectory: string,
): TemplateTsconfig | undefined {
  const configPath = resolve(projectRoot, "tsconfig.json");
  if (!existsSync(configPath)) return undefined;
  const loaded = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(
    loaded.config ?? {},
    ts.sys,
    dirname(configPath),
    { noEmit: true },
    configPath,
  );
  const portable = (path: string) => resolve(path).replaceAll("\\", "/");
  const checks = portable(resolve(projectRoot, generatedDirectory, TEMPLATE_CHECKS_FILE));
  const listed = (listedFiles(loaded.config, configPath) ?? []).map(portable);
  return {
    reactJsx: parsed.options.jsx === ts.JsxEmit.ReactJSX,
    files: new Set(parsed.fileNames.map(portable)),
    listsChecks: listed.includes(checks),
  };
}

/**
 * Reads the `files` a configuration lists, its own or the nearest inherited one.
 * @param config - Parsed JSON of one configuration file.
 * @param configPath - Its absolute path.
 * @returns Absolute paths, or undefined when no file in the chain lists `files`.
 */
function listedFiles(config: unknown, configPath: string): readonly string[] | undefined {
  const record = isRecord(config) ? config : {};
  if (Array.isArray(record.files))
    return record.files
      .filter((file): file is string => typeof file === "string")
      .map((file) => resolve(dirname(configPath), file));
  const parents = typeof record.extends === "string" ? [record.extends] : record.extends;
  if (!Array.isArray(parents)) return undefined;
  for (const parent of [...parents].reverse()) {
    if (typeof parent !== "string" || !parent.startsWith(".")) continue;
    const path = resolve(dirname(configPath), parent.endsWith(".json") ? parent : `${parent}.json`);
    if (!existsSync(path)) continue;
    const found = listedFiles(ts.readConfigFile(path, ts.sys.readFile).config, path);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * Checks for a plain object.
 * @param value - Any value.
 * @returns Whether it is a non-array object.
 */
function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
