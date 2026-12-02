/**
 * Chooses the configuration `relkit check` passes to the project's compiler. A project whose
 * `tsconfig.json` already lists the generated route checks, without a `rootDir` that excludes
 * them, is checked exactly as plain `tsc -p tsconfig.json` would check it. Otherwise RelKit
 * writes `tsconfig.check.json` beside the generated files: it extends the project configuration,
 * lists the same files plus the route checks, and widens only the no-emit validation root.
 */
import { writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import type ts from "../typescript-parser.js";

/** Generated wrapper configuration, written only when the project's own does not suffice. */
export const CHECK_CONFIG_FILE = "tsconfig.check.json";

/**
 * Returns the configuration to check, writing the wrapper when needed.
 * @param configPath - Project `tsconfig.json`.
 * @param parsed - The project configuration as the private parser reads it.
 * @param routeChecks - Generated route checks file, when it exists.
 * @returns Absolute path of the configuration for `tsc -p`.
 */
export function checkConfigPath(
  configPath: string,
  parsed: ts.ParsedCommandLine,
  routeChecks: string | undefined,
): string {
  if (routeChecks === undefined) return configPath;
  const rootDir = parsed.options.rootDir;
  const widened = rootDir === undefined ? undefined : routeValidationRoot(rootDir, routeChecks);
  const listed = parsed.fileNames.some((file) => resolve(file) === routeChecks);
  if (listed && widened === rootDir) return configPath;
  const directory = dirname(routeChecks);
  const output = resolve(directory, CHECK_CONFIG_FILE);
  const wrapper = extendedConfig(configPath, parsed, output, [routeChecks]);
  writeFileSync(output, `${JSON.stringify(wrapper, null, 2)}\n`);
  return output;
}

/**
 * Builds the configuration of a check that lists probe files beside the project's own.
 * @param configPath - Project `tsconfig.json`.
 * @param parsed - The project configuration as the private parser reads it.
 * @param output - Absolute path the configuration is written to.
 * @param added - Absolute files to check as well.
 * @returns The configuration; an incremental project keeps its own build information.
 */
export function probeConfig(
  configPath: string,
  parsed: ts.ParsedCommandLine,
  output: string,
  added: readonly string[],
) {
  const config = extendedConfig(configPath, parsed, output, added);
  const incremental = parsed.options.incremental === true || parsed.options.composite === true;
  if (!incremental) return config;
  return {
    ...config,
    compilerOptions: { ...config.compilerOptions, tsBuildInfoFile: "./tsconfig.tsbuildinfo" },
  };
}

/** Extends the project configuration with explicit files and a validation root that holds them. */
function extendedConfig(
  configPath: string,
  parsed: ts.ParsedCommandLine,
  output: string,
  added: readonly string[],
) {
  const path = (file: string) => {
    const local = relative(dirname(output), file).replaceAll("\\", "/");
    return local.startsWith(".") ? local : `./${local}`;
  };
  const root = parsed.options.rootDir;
  const rootDir = root === undefined ? undefined : added.reduce(routeValidationRoot, root);
  return {
    extends: path(configPath),
    compilerOptions: rootDir === undefined ? {} : { rootDir: path(rootDir) },
    files: [...new Set([...parsed.fileNames, ...added].map((file) => resolve(file)))].map(path),
    include: [],
    ...(parsed.projectReferences === undefined
      ? {}
      : { references: parsed.projectReferences.map((entry) => ({ path: path(entry.path) })) }),
  };
}

/**
 * Widens only the no-emit validation root to include generated TypeScript assertions.
 * @param rootDir - Authored validation root.
 * @param routeChecks - Generated route assertion file requiring the same validation.
 * @returns A shared ancestor root without changing emitted production source paths.
 */
export function routeValidationRoot(rootDir: string, routeChecks: string): string {
  for (;;) {
    const path = relative(rootDir, routeChecks);
    if (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path)) return rootDir;
    const parent = dirname(rootDir);
    if (parent === rootDir) return rootDir;
    rootDir = parent;
  }
}
