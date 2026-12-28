/**
 * Loads `@better-auth/core/db/internal` from beside the installed `better-auth`, so the schema check
 * registers in the same module instance Better Auth reads it from. The application never declares
 * `@better-auth/core`; `better-auth` carries it at the exact version RelKit pins.
 */

/** A table as the schema check compares it. */
export interface SchemaTable {
  readonly name: string;
  readonly columns: readonly {
    readonly name: string;
    readonly nullable: boolean;
    readonly hasDefault: boolean;
  }[];
}

/** The helpers RelKit's adapter uses, as `@better-auth/core` 1.7.32 exports them. */
export interface BetterAuthSchemaHelpers {
  readonly registerSchemaCheck: (adapter: object, check: unknown) => void;
  readonly createSchemaCheck: (find: () => Promise<unknown>, source: "database") => unknown;
  readonly diffSchema: (expected: unknown, actual: readonly SchemaTable[]) => unknown;
  readonly getExpectedSchema: (options: object) => unknown;
}

/** Reads a package manifest, or undefined when the URL has none. */
async function manifest(url: URL): Promise<Record<string, any> | undefined> {
  try {
    return (
      (await import(url.href, { with: { type: "json" } })) as { default: Record<string, any> }
    ).default;
  } catch {
    return undefined;
  }
}

/**
 * Imports Better Auth's schema-check helpers.
 * @returns The module `better-auth` itself loads.
 * @throws Error when `@better-auth/core` cannot be found beside `better-auth`.
 */
export async function betterAuthSchemaHelpers(): Promise<BetterAuthSchemaHelpers> {
  let root = new URL("./", import.meta.resolve("better-auth/adapters"));
  // better-auth's package root, then each node_modules above it, as Node resolves a dependency.
  while ((await manifest(new URL("package.json", root)))?.name !== "better-auth") {
    const parent = new URL("../", root);
    if (parent.href === root.href) throw new Error("better-auth's package root was not found");
    root = parent;
  }
  for (let base = root; ; base = new URL("../", base)) {
    const core = new URL("node_modules/@better-auth/core/", base);
    const found = await manifest(new URL("package.json", core));
    const entry: unknown = found?.exports?.["./db/internal"]?.default;
    if (typeof entry === "string")
      return (await import(new URL(entry, core).href)) as BetterAuthSchemaHelpers;
    if (new URL("../", base).href === base.href)
      throw new Error("@better-auth/core was not found beside better-auth");
  }
}
