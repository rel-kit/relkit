/**
 * The incremental state RelKit gives the project's type-check (design D10): a state file under
 * `.relkit/cache/typecheck`, unless the project's `tsconfig.json` already sets `incremental` or
 * `composite`, in which case the project's own setting applies and RelKit passes nothing. Both
 * TypeScript 5.9 and 7 take the flags (task 1.9).
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "../typescript-parser.js";

/**
 * Tells whether a project's configuration turns on incremental state itself.
 * @param configPath - Absolute `tsconfig.json` path.
 * @returns True when the effective options set `incremental` or `composite`.
 */
export function configSetsIncremental(configPath: string): boolean {
  if (!existsSync(configPath)) return false;
  const text = readFileSync(configPath, "utf8");
  // Without `extends` the file alone decides, and the compiler (about 100 ms to load) is not needed.
  if (!/"extends"\s*:/u.test(text)) return /"(?:incremental|composite)"\s*:\s*true\b/u.test(text);
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error !== undefined) return false;
  const parsed = ts.parseJsonConfigFileContent(
    config.config,
    { ...ts.sys, readDirectory: () => [] },
    join(configPath, ".."),
    {},
    configPath,
  );
  return parsed.options.incremental === true || parsed.options.composite === true;
}

/**
 * The flags that keep the type-check's state between runs.
 * @param request - Absolute project root and `tsconfig.json` path, and the state file name
 *   without extension, such as `dev` or a check mode.
 * @returns `--incremental --tsBuildInfoFile <path>`, or nothing when the project sets its own.
 */
export function incrementalTypecheckArguments(request: {
  readonly projectRoot: string;
  readonly configPath: string;
  readonly name: string;
}): readonly string[] {
  const { projectRoot, configPath, name } = request;
  if (configSetsIncremental(configPath)) return [];
  const directory = join(projectRoot, ".relkit", "cache", "typecheck");
  mkdirSync(directory, { recursive: true });
  return ["--incremental", "--tsBuildInfoFile", join(directory, `${name}.tsbuildinfo`)];
}
