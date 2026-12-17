/**
 * The entities of an exported service in its library (design D13, Labs): the files of its
 * `entities/` folder, each entity with the key the package's database service registers it under,
 * and the built modules an importing application makes its prefixed instances from.
 */
import { join } from "node:path";
import { Effect } from "effect";
import { nameOfStoredId } from "relkit/contracts";
import type { ExportEntity } from "relkit/services";
import { cliAdapterError } from "../cli-errors.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import type { LibraryGraph } from "./library-graph.js";
import type { ProbedExport } from "./library-probe.js";

/**
 * The entity files of a service, each with its built module.
 * @param projectRoot - The package root.
 * @param built - The folder that holds `src`'s output.
 * @param folder - The service's folder.
 * @returns Each `src/services/<folder>/entities/*.entity.ts` with its built `.js` file.
 */
export const entityFilesEffect = Effect.fn("Library.entityFiles")(function* (
  projectRoot: string,
  built: string,
  folder: string,
) {
  const files = yield* CliFileSystem;
  const sources = yield* files.files(projectRoot, [`src/services/${folder}/entities/*.entity.ts`]);
  return [...sources]
    .sort()
    .map((source) => [source, join(built, source.slice(4).replace(/\.ts$/u, ".js"))] as const);
});

/**
 * The contract's entities of a service: each probed entity with its registered key.
 * @param graph - The checked graph.
 * @param probed - What the probe read from the service's entity files.
 * @returns The entities, sorted by name; fails when one is not registered in a database service.
 */
export const exportEntitiesEffect = Effect.fn("Library.entities")(function* (
  graph: LibraryGraph,
  probed: ProbedExport["entities"],
) {
  const keys = registeredKeys(graph);
  const entities: ExportEntity[] = [];
  for (const { file, ...entity } of probed) {
    const key = keys.get(entity.name);
    if (key === undefined)
      return yield* Effect.fail(
        cliAdapterError(
          "library.entities",
          new Error(
            `${file} declares ${entity.name}, and no database service registers it: add it to the entities of the package's defineDatabase.`,
          ),
        ),
      );
    entities.push({ ...entity, key });
  }
  return entities.sort((a, b) => a.name.localeCompare(b.name, "en"));
});

/**
 * The members the built export attaches for its entities, one per entity file.
 * @param service - Stored ID of the service.
 * @param entities - The contract's entities.
 * @param probed - What the probe read, which names each entity's file.
 * @returns Each entity as a member `<service>.<key>` of kind `entity`, with its source file.
 */
export function entityMembers(
  service: string,
  entities: readonly ExportEntity[],
  probed: ProbedExport["entities"],
): readonly { readonly name: string; readonly kind: string; readonly file: string }[] {
  return entities.map((entity) => ({
    name: `${nameOfStoredId(service)}.${entity.key}`,
    kind: "entity",
    file: probed.find((found) => found.name === entity.name)!.file,
  }));
}

/** The key each entity name is registered under in the package's database services. */
function registeredKeys(graph: LibraryGraph): ReadonlyMap<string, string> {
  const keys = new Map<string, string>();
  for (const node of graph.nodes) {
    const capability = node["capability"] as
      { readonly kind?: unknown; readonly entities?: unknown } | undefined;
    if (capability?.kind !== "database" || !Array.isArray(capability.entities)) continue;
    for (const entry of capability.entities as readonly { name?: unknown; entity?: unknown }[])
      if (typeof entry.entity === "string" && typeof entry.name === "string")
        if (!keys.has(entry.entity)) keys.set(entry.entity, entry.name);
  }
  return keys;
}
