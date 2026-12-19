import { Effect } from "effect";
import { importedEntityRegistry, importRegistry } from "./context-registry-imports.js";
import { runCompilerSync } from "./compatibility.js";
import { observeCompiler } from "./observability.js";
import { resolve } from "node:path";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import type { ContextRegistryGenerationOptions } from "./context-registry.types.js";
import { identityKey } from "./context-registry-identities.js";
import {
  hasCapability,
  hasEmailEntry,
  isDatabaseService,
} from "./context-registry-capabilities.js";
import { templateNameRegistries } from "./template-files.js";
import { applicationNames, nameRegistries } from "./context-registry-names.js";
import { deprecatedKey, importPath } from "./context-registry-paths.js";
import { exportRegistry } from "./context-registry-exports.js";
export type { ContextRegistryGenerationOptions } from "./context-registry.types.js";
export { identityKey, resolvedIdentities, storedIdOf } from "./context-registry-identities.js";

export const CONTEXT_REGISTRY_FILE = "context-registry.d.ts";

/**
 * Renders context registry declarations for graph-visible resources.
 * @param descriptors - Ordered normalized descriptors.
 * @param options - Caller-supplied configuration for this operation.
 * @returns A lazy effect that renders context registry declarations for graph-visible resources; unexpected access failures remain defects.
 * @see {@link normalizeCompilationEffect} for shared lazy composition and the execution boundary.
 */
export const generateContextRegistryEffect = Effect.fn("Compiler.generateContextRegistry")(
  function* (
    descriptors: readonly ExtractedDescriptor[],
    options: ContextRegistryGenerationOptions,
  ) {
    const root = resolve(options.projectRoot);
    const output = resolve(root, options.generatedDirectory ?? ".relkit/generated");
    const application = descriptors.find((entry) => entry.descriptor.kind === "app");
    const databases = descriptors.filter((entry) => isDatabaseService(entry));
    const database = databases.find((entry) => isDatabaseService(entry, true)) ?? databases[0];
    const auth = descriptors.find((entry) => hasCapability(entry, "better-auth"));
    const constants = descriptors.filter((entry) => entry.descriptor.kind === "constants");
    const prompts = descriptors.filter((entry) => entry.descriptor.kind === "prompt");
    const tasks = registryEntries(descriptors, "task", output, root);
    const jobs = registryEntries(descriptors, "job", output, root);
    const handle = handleRegistries(descriptors, output, root, options.identities);
    const email = application !== undefined && hasEmailEntry(application);
    // Template names on disk, and each email and PDF id mapped to its descriptor's type.
    const emails = registryEntries(
      descriptors,
      "email",
      output,
      root,
      undefined,
      options.identities,
    );
    const pdfs = registryEntries(descriptors, "pdf", output, root, undefined, options.identities);
    const templates = templateNameRegistries(root, emails.length + pdfs.length > 0);
    const exported = exportRegistry(root, output);
    const fields = [
      database === undefined
        ? undefined
        : `    readonly database: import("relkit/database").Database<${importType(database, output, root)}>;`,
      auth === undefined
        ? undefined
        : `    readonly auth: import("relkit/functions").AuthContext<import("@relkit/better-auth").InferBetterAuthSession<${importType(auth, output, root)}["handler"]>>;`,
      constants.length === 0
        ? undefined
        : `    readonly constants: ${constants.map((entry) => `import("relkit").ResolvedConstants<${importType(entry, output, root)}>`).join(" & ")};`,
      prompts.length === 0
        ? undefined
        : `    readonly prompts: { ${prompts.map((entry) => `readonly ${JSON.stringify(entry.exportName)}: import("relkit").ResolvedPrompt<${importType(entry, output, root)}>`).join("; ")} };`,
      ...exported.props,
    ].filter((value): value is string => value !== undefined);
    return [
      ...(application === undefined
        ? []
        : [
            `type RelkitApplicationEnv = import("relkit/config").ResolvedEnv<${importType(application, output, root)}["env"]["shape"]>;`,
            // The entry names per kind of feature, so `connection` accepts only those.
            `type RelkitApplicationConnections = import("relkit/config").ApplicationConnectionsOf<${importType(application, output, root)}>;`,
            `type RelkitDatabaseDrivers = import("relkit/config").DatabaseDriversOf<${importType(application, output, root)}>;`,
            // What each email entry's adapter declares it can do, read from its `behavior` value.
            ...(email
              ? [
                  `type RelkitEmailEntries = import("relkit/emails/provider").EmailEntriesOf<${importType(application, output, root)}>;`,
                ]
              : []),
          ]),
      // The names of the access control, so function access rules accept only names it declares.
      ...(auth === undefined
        ? []
        : [
            `type RelkitApplicationAccess = import("@relkit/better-auth").InferBetterAuthAccess<${importType(auth, output, root)}["handler"]>;`,
          ]),
      ...(application === undefined && auth === undefined ? [] : [""]),
      "declare global {",
      "  namespace Relkit {",
      ...(application === undefined
        ? ["    interface ApplicationEnv {}"]
        : [
            "    interface ApplicationEnv extends RelkitApplicationEnv {}",
            "    interface ApplicationConnections extends RelkitApplicationConnections {}",
            "    interface DatabaseDrivers extends RelkitDatabaseDrivers {}",
            ...(email ? ["    interface EmailEntries extends RelkitEmailEntries {}"] : []),
          ]),
      "    interface ApplicationContextRegistry {",
      ...fields,
      "    }",
      ...(auth === undefined
        ? []
        : ["    interface ApplicationAccess extends RelkitApplicationAccess {}"]),
      "    interface TaskRegistry {",
      ...tasks,
      "    }",
      "    interface JobRegistry {",
      ...jobs,
      "    }",
      ...handle,
      ...nameRegistries(
        applicationNames(descriptors, options.identities),
        (entry) => importType(entry, output, root),
        options.publicFunctions,
      ),
      ...exported.hooks,
      ...importRegistry(descriptors, output, root, options.identities),
      ...importedEntityRegistry(descriptors, output, root),
      ...(templates.length === 0
        ? []
        : [
            ...templates,
            "    interface Emails {",
            ...emails,
            "    }",
            "    interface Pdfs {",
            ...pdfs,
            "    }",
          ]),
      "  }",
      "}",
      "",
      "export {};",
      "",
    ].join("\n");
  },
  (effect, descriptors, options) =>
    observeCompiler("generation", "generateContextRegistry", effect, () => ({
      descriptors: descriptors.length,
    })),
);

/**
 * Renders context registry declarations for graph-visible resources.
 * @param descriptors - Ordered normalized descriptors.
 * @param options - Caller-supplied configuration for this operation.
 * @returns Generated TypeScript source for graph-visible context resources.
 */
export function generateContextRegistry(
  descriptors: readonly ExtractedDescriptor[],
  options: ContextRegistryGenerationOptions,
): string {
  return runCompilerSync(generateContextRegistryEffect(descriptors, options));
}

/**
 * Projects context registry entries for one resource kind.
 * @param descriptors - Ordered normalized descriptors.
 * @param kind - Descriptor or syntax category.
 * @param output - Generated output filename.
 * @param root - Canonical root used for path resolution.
 * @returns Context registry property declarations for the requested resource kind.
 */
function registryEntries(
  descriptors: readonly ExtractedDescriptor[],
  kind: string,
  output: string,
  root: string,
  include: (entry: ExtractedDescriptor) => boolean = () => true,
  identities?: ReadonlyMap<string, string>,
  handlePath?: string,
): readonly string[] {
  const seen = new Set<string>();
  const idOf = (entry: ExtractedDescriptor) =>
    identities?.get(identityKey(entry.reference.module, entry.exportName)) ?? entry.descriptor.id;
  return descriptors
    .filter((entry) => entry.descriptor.kind === kind && include(entry))
    .sort(
      (left, right) =>
        idOf(left).localeCompare(idOf(right)) ||
        left.reference.module.localeCompare(right.reference.module) ||
        left.exportName.localeCompare(right.exportName),
    )
    .flatMap((entry) => {
      const id = idOf(entry);
      if (seen.has(id)) return [];
      seen.add(id);
      const module = importPath(output, root, entry.reference.module);
      return [
        ...deprecatedKey(handlePath, id),
        `    readonly ${JSON.stringify(id)}: typeof import(${JSON.stringify(module)})[${JSON.stringify(entry.exportName)}];`,
      ];
    });
}

/**
 * Renders the registries that type the runtime handle returned by `getRelkit()`.
 * @param descriptors - Ordered normalized descriptors.
 * @param output - Generated output filename.
 * @param root - Canonical root used for path resolution.
 * @returns Interface declarations keyed by service or descriptor ID.
 */
function handleRegistries(
  descriptors: readonly ExtractedDescriptor[],
  output: string,
  root: string,
  identities: ReadonlyMap<string, string> | undefined,
): readonly string[] {
  // The last element is the handle path that replaces the ID keys (design D13).
  const sections: readonly (readonly [
    string,
    string,
    (entry: ExtractedDescriptor) => boolean,
    string?,
  ])[] = [
    ["HandleServices", "service", () => true],
    ["HandleDatabases", "service", (entry) => isDatabaseService(entry)],
    ["HandleCaches", "cache", () => true, "cache"],
    ["HandleBuckets", "bucket", () => true, "buckets"],
    ["HandleChannels", "channel", () => true, "channels"],
    ["HandleAgents", "agent", () => true, "agents"],
  ];
  return sections.flatMap(([name, kind, include, path]) => [
    `    interface ${name} {`,
    ...registryEntries(descriptors, kind, output, root, include, identities, path),
    "    }",
  ]);
}

/**
 * Renders a type import for a generated context registry entry.
 * @param entry - Validated entry to project.
 * @param output - Generated output filename.
 * @param root - Canonical root used for path resolution.
 * @returns A TypeScript type import for the resource's source binding.
 */
function importType(entry: ExtractedDescriptor, output: string, root: string): string {
  const module = importPath(output, root, entry.reference.module);
  return `typeof import(${JSON.stringify(module)})[${JSON.stringify(entry.exportName)}]`;
}
