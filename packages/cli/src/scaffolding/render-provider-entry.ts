/**
 * Adds one adapter of a `providers` category to a project: `providers.<category>.default` in
 * `relkit.config.ts`, the adapter's package and its variables in the environment example. The entry
 * is written in the category form (design D24): an earlier flat `providers` map is first moved into
 * categories by the rule `provider-categories`, and one it cannot move stops the scaffold. The entry
 * `default` reads the adapter's plain variable names. `relkit add email` and
 * `relkit add notification` share it, each with a table of its own.
 */

import { Effect } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import type { ScaffoldDependencyName } from "create-relkit/scaffold-catalog";
import { providerCategoriesRule } from "../migration/code-rules/provider-categories.js";
import { PlanBuilder } from "./plan-builder.js";
import type { DiscoveredProfile } from "./project-discovery-types.js";
import {
  addFactoryObjectMember,
  addSourceImport,
  readFactoryObject,
  staticPropertyName,
} from "./source-edit.js";

/** One shipped adapter that `--provider` can add. */
export interface ProviderEntryRow {
  /** The value of `--provider`. */
  readonly value: string;
  /** The adapter's package. */
  readonly package: ScaffoldDependencyName;
  /** The factory the entry calls, imported from the package. */
  readonly factory: string;
  /** The variables the adapter reads, listed blank in the environment example. */
  readonly variables: readonly string[];
}

/** The key a new entry gets: `default` reads the adapter's plain variable names. */
const ENTRY = "default";
/** The `defineApp` key that holds the categories. */
const STORE = "providers";

/**
 * Finds the entry a category's features use.
 * @param builder - Per-request planning owner.
 * @param category - The category of `providers`.
 * @returns The default entry, else the first one, or undefined when there is none.
 */
export function usedProviderEntry(
  builder: PlanBuilder,
  category: "email" | "push",
): DiscoveredProfile | undefined {
  const entries = builder.profiles.filter((profile) => profile.capability === category);
  return entries.find((entry) => entry.isDefault) ?? entries[0];
}

/**
 * Plans the entry, its package and its variables.
 * @param builder - Per-request planning owner.
 * @param category - The category of `providers` that gets the entry.
 * @param row - The adapter.
 * @param command - The command that adds it, named when the configuration cannot be edited.
 * @returns The entry's path, such as `providers.email.default`, after the edits are planned.
 */
export const planProviderEntryEffect = Effect.fn("Scaffold.providerEntry")(function* (
  builder: PlanBuilder,
  category: "email" | "push",
  row: ProviderEntryRow,
  command: string,
) {
  yield* builder.dependencyEffect(row.package);
  yield* builder.updateEffect("relkit.config.ts", (source) =>
    addSourceImport(source, "relkit.config.ts", `import { ${row.factory} } from "${row.package}";`),
  );
  yield* builder.updateEffect("relkit.config.ts", (source) => {
    const factory = builder.discovery.appFactory;
    if (!hasStore(source, factory))
      return addFactoryObjectMember(
        source,
        "relkit.config.ts",
        [factory],
        [],
        STORE,
        `${STORE}: { ${category}: { ${ENTRY}: ${row.factory}() } }`,
      );
    return addFactoryObjectMember(
      categoryForm(source, command),
      "relkit.config.ts",
      [factory],
      [STORE, category],
      ENTRY,
      `${ENTRY}: ${row.factory}()`,
    );
  });
  for (const variable of row.variables) yield* builder.envExampleEffect(variable, "");
  yield* builder.registerProfileEffect({
    capability: category,
    name: ENTRY,
    adapter: row.factory,
    isDefault: true,
  });

  return `${STORE}.${category}.${ENTRY}`;
});

/**
 * Moves an earlier flat `providers` map into categories, as `relkit migrate` would.
 * @param source - `relkit.config.ts` text.
 * @param command - The command to run again once an entry that cannot be told is moved.
 * @returns The text with `providers` in the category form.
 * @throws AddScaffoldError when an entry's category cannot be told.
 */
function categoryForm(source: string, command: string): string {
  const result = providerCategoriesRule.apply(
    { path: "relkit.config.ts", text: source },
    { sources: new Map(), root: "", rootExports: new Set(), version: "" },
  );
  const [finding] = result.findings;
  if (finding !== undefined)
    throw new AddScaffoldError(
      ADD_FAILURE_CODES.unsupportedSourceShape,
      `relkit.config.ts: ${finding.message} Then run ${command} again.`,
    );
  return result.text;
}

/**
 * Checks whether the app object has a `providers` key.
 * @param source - `relkit.config.ts` text.
 * @param factory - The app factory name.
 * @returns Whether the key is present.
 */
function hasStore(source: string, factory: string): boolean {
  try {
    const object = readFactoryObject(source, "relkit.config.ts", [factory]);
    return object.properties.some((property) => staticPropertyName(property.name) === STORE);
  } catch {
    return false;
  }
}
