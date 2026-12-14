/**
 * Reads the entry keys of the project's `defineApp` call for rule `test-fakes`, so a replacement
 * keyed by capability and profile can be addressed by configuration key and entry: a job profile
 * that is a `database` entry stays there, and every other job, model and email profile goes under
 * its `providers` category, which rule `provider-categories` moves a flat map into.
 */
import { PROVIDER_CATEGORY_OF_CAPABILITY } from "relkit/contracts";
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import { objectProperty, propertyName } from "../code-edits.js";
import { defineCalls, relkitLocals } from "./rule-support.js";

/** The entry keys of `database`, as far as they could be read. */
export interface ConfigEntries {
  readonly database: ReadonlySet<string>;
}

const CONFIG = /(?:^|\/)relkit\.config\.[cm]?[jt]s$/;

/** The store key of each capability a store serves; `providers` categories hold the others. */
const STORE_OF_CAPABILITY: ReadonlyMap<string, string> = new Map([
  ["bucket", "storage"],
  ["cache", "cache"],
  ["realtime", "cache"],
  ["agent-state", "cache"],
  ["event", "database"],
]);

/**
 * Reads the database entry keys from the project's configuration file, if it has one.
 * @param sources - Every authored source file by project-relative path.
 * @returns The keys; empty when no configuration could be read.
 */
export function configEntries(sources: ReadonlyMap<string, string>): ConfigEntries {
  const database = new Set<string>();
  for (const [path, text] of sources) {
    if (!CONFIG.test(path) || !text.includes("defineApp")) continue;
    const source = parseCodeSource(path, text);
    for (const { options } of defineCalls(source, relkitLocals(source, "defineApp"))) {
      const property = objectProperty(options, "database");
      if (property === undefined || !ts.isPropertyAssignment(property)) continue;
      if (!ts.isObjectLiteralExpression(property.initializer)) continue;
      for (const entry of property.initializer.properties) {
        const name = entry.name === undefined ? undefined : propertyName(entry.name);
        if (name !== undefined) database.add(name);
      }
    }
  }
  return { database };
}

/**
 * Addresses one capability-keyed replacement by configuration key, and category under
 * `providers`.
 * @param capability - The capability key of the earlier `providers` option.
 * @param profile - The profile key.
 * @param config - The configuration's entry keys.
 * @returns The path above the entry, such as `["providers", "jobs"]`; undefined for an unknown
 * capability.
 */
export function entryGroup(
  capability: string,
  profile: string,
  config: ConfigEntries,
): readonly string[] | undefined {
  if (capability === "job" && config.database.has(profile)) return ["database"];
  const store = STORE_OF_CAPABILITY.get(capability);
  if (store !== undefined) return [store];
  const category = PROVIDER_CATEGORY_OF_CAPABILITY[capability];
  return category === undefined ? undefined : ["providers", category];
}
