/** Inspects application configuration syntax to discover public factory configuration and provider choices without importing executable application code. */

import {
  objectProperty,
  objectPropertyObject,
  callName,
  callStringOption,
  unwrap,
  optional,
} from "./project-discovery-app-helpers.js";
import { dirname, join, resolve } from "node:path";
import ts from "../typescript-parser.js";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import type { DiscoveredProfile } from "./project-discovery-types.js";
import { readFactoryObject, staticPropertyName } from "./source-edit.js";
import { EMAIL_PROVIDERS } from "./email-providers.js";
/** The entry keys of `defineApp`. */
const STORES = ["database", "cache", "storage", "providers"] as const;
/** Job services among the entry functions of `providers`; every other entry there is a model. */
const JOB_SERVICES = new Set(["inngest", "trigger"]);
/**
 * Reads the canonical app factory and its source-declared environment/providers.
 * @param source - Authored source text inspected or transformed without execution.
 * @param path - Path inside the current project or owned resource.
 * @param root - Absolute project or owned resource root.
 * @returns The recognized app factory, optional environment source path and provider profiles.
 */
export function readAppDiscovery(
  source: string,
  path: string,
  root: string,
): {
  readonly factory: "defineApp" | "defineConfig";
  readonly envPath?: string;
  readonly profiles: readonly DiscoveredProfile[];
} {
  for (const factory of ["defineApp", "defineConfig"] as const) {
    try {
      const object = readFactoryObject(source, path, [factory]);
      return {
        factory,
        ...optional("envPath", importedEnvPath(source, object, path, root)),
        profiles: readProfiles(object),
      };
    } catch (error) {
      if (factory === "defineConfig") throw error;
    }
  }
  throw new AddScaffoldError(
    ADD_FAILURE_CODES.unsupportedSourceShape,
    `${path} has no canonical app.`,
  );
}
/**
 * Reads the entries of `database`, `cache`, `storage` and `providers`, one fact per feature kind
 * an entry serves: a Postgres entry runs jobs and events, a cache entry serves caches.
 * @param object - App factory's object-literal argument.
 * @returns Source-discovered entry facts without importing the configuration.
 */
function readProfiles(object: ts.ObjectLiteralExpression): DiscoveredProfile[] {
  const facts = STORES.flatMap((store) => {
    const map = objectPropertyObject(object, store);
    return storeEntries(store, map).flatMap(({ entry, category }) => {
      const name = staticPropertyName(entry.name);
      const expression = ts.isPropertyAssignment(entry) ? unwrap(entry.initializer) : undefined;
      if (name === undefined) return [];
      const adapter =
        expression && ts.isCallExpression(expression) ? callName(expression) : undefined;
      const modelId =
        expression && ts.isCallExpression(expression)
          ? (callStringOption(expression, "model") ?? callStringOption(expression, "defaultModel"))
          : undefined;
      const served = category === undefined ? capabilities(store, adapter, name) : [category];
      return served.map((capability) => ({
        store,
        capability,
        name,
        ...optional("adapter", adapter),
        ...optional("modelId", capability === "model" ? modelId : undefined),
      }));
    });
  });
  // A job service of `providers` takes jobs before a database entry, as at run time.
  const services = facts.some((item) => item.capability === "job" && item.store === "providers");
  return facts.map(({ store, ...fact }) => {
    const kind = facts.filter(
      (item) =>
        item.capability === fact.capability &&
        (fact.capability !== "job" || !services || item.store === "providers"),
    );
    const candidate = kind.some((item) => item.name === fact.name && item.store === store);
    return {
      ...fact,
      isDefault:
        candidate && (fact.name === "default" || (kind.length === 1 && !kind.some(isNamedDefault))),
    };
  });
}

/**
 * Names the feature kinds one entry serves.
 * @param store - The `defineApp` key holding the entry.
 * @param adapter - The entry function, such as `postgres` or `inngest`.
 * @param name - The entry key: an adapter under `push` serves push, a third-party one under
 *   `email` emails.
 * @returns The kinds whose features may use the entry.
 */
function capabilities(
  store: (typeof STORES)[number],
  adapter: string | undefined,
  name: string,
): DiscoveredProfile["capability"][] {
  if (store === "database")
    return adapter === "postgres" ? ["database", "job", "event"] : ["database"];
  if (store === "cache") return ["cache"];
  if (store === "storage") return ["bucket"];
  if (name === "push") return ["push"];
  if (name === "email" || EMAIL_PROVIDERS.some((row) => row.factory === adapter)) return ["email"];
  return adapter !== undefined && JOB_SERVICES.has(adapter) ? ["job"] : ["model"];
}

/** The capability of each category of `providers`. */
const CATEGORY_CAPABILITY: Readonly<Record<string, DiscoveredProfile["capability"]>> = {
  ai: "model",
  jobs: "job",
  email: "email",
  push: "push",
};

/**
 * Lists the entries of one store; for `providers` in the category form, the entries of each
 * category with the capability the category holds.
 * @param store - The `defineApp` key.
 * @param map - Its object literal, if written inline.
 * @returns Each entry, with its category's capability where it has one.
 */
function storeEntries(
  store: (typeof STORES)[number],
  map: ts.ObjectLiteralExpression | undefined,
): readonly {
  readonly entry: ts.ObjectLiteralElementLike;
  readonly category?: DiscoveredProfile["capability"];
}[] {
  return (map?.properties ?? []).flatMap((entry) => {
    const name = staticPropertyName(entry.name);
    const value = ts.isPropertyAssignment(entry) ? unwrap(entry.initializer) : undefined;
    const category =
      name !== undefined && Object.hasOwn(CATEGORY_CAPABILITY, name)
        ? CATEGORY_CAPABILITY[name]
        : undefined;
    if (store !== "providers" || category === undefined || !value) return [{ entry }];
    if (!ts.isObjectLiteralExpression(value)) return [{ entry }];
    return value.properties.map((inner) => ({ entry: inner, category }));
  });
}

function isNamedDefault(fact: { readonly name: string }): boolean {
  return fact.name === "default";
}
/**
 * Resolves the statically imported environment source for a shorthand env property.
 * @param source - Authored source text inspected or transformed without execution.
 * @param object - Object-literal AST whose properties are inspected.
 * @param appPath - App configuration source path used to resolve its imports.
 * @param root - Absolute project or owned resource root.
 * @returns The environment import's resolved TypeScript path, or undefined when not statically discoverable.
 */
function importedEnvPath(
  source: string,
  object: ts.ObjectLiteralExpression,
  appPath: string,
  root: string,
): string | undefined {
  const env = objectProperty(object, "env");
  if (!env || !ts.isShorthandPropertyAssignment(env)) return undefined;
  const file = ts.createSourceFile(appPath, source, ts.ScriptTarget.Latest, true);
  // `import env from` (earlier) or `import { env } from` (named exports, design D2).
  const binds = (clause: ts.ImportClause | undefined) =>
    clause?.name?.text === env.name.text ||
    (clause?.namedBindings !== undefined &&
      ts.isNamedImports(clause.namedBindings) &&
      clause.namedBindings.elements.some((element) => element.name.text === env.name.text));
  const declaration = file.statements
    .filter(ts.isImportDeclaration)
    .find((statement) => binds(statement.importClause));
  if (!declaration || !ts.isStringLiteralLike(declaration.moduleSpecifier)) return undefined;
  const specifier = declaration.moduleSpecifier.text;
  const imported = specifier.startsWith("@app/")
    ? join(root, "src", specifier.slice(5))
    : resolve(dirname(appPath), specifier);
  return imported.replace(/\.js$/, ".ts");
}
