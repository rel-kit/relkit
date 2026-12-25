/**
 * The members of an imported service as the evaluator snapshots them (design D8 and D20, Labs). A
 * `service.ts` export made by `importService` holds no member of its own; its members are instances
 * of the export's, made here under the folder's service name. Each is snapshotted as an entry of the
 * import's export, `module.<export>["<kind>:<word>"]`, which is how the generated manifest reaches and
 * binds it, with the package, version, export and package name in its metadata. A package that
 * resolves its own `relkit` is refused here, where the check runs, and not at startup, where a
 * bundled server may load the package beside its own copy.
 */
import { existsSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  exportContractOf,
  exportLocationOf,
  importedListsOf,
  importedMembersOf,
  connectionKeyOf,
  importStateOf,
  importedEntityNodes,
  isBuiltInPackage,
  ImportRuntimeCopyError,
} from "relkit/services";
import { Data, Effect } from "effect";
import {
  EvaluatorExportSnapshot,
  EvaluatorManifestReference as ReferenceSchema,
} from "./evaluator-protocol-schema.js";
import type {
  EvaluatorCandidate,
  EvaluatorExportSnapshot as ExportSnapshot,
  EvaluatorManifestReference,
  EvaluatorRequest,
} from "./evaluator-protocol.types.js";
import { bindEvaluatedSiblingsEffect } from "./evaluator-siblings.js";
import { snapshotDescriptorEffect } from "./evaluator-snapshot.js";
import { serviceImportsOf } from "./service-imports.js";
import type { SnapshotDescriptorLike } from "./evaluator-snapshot.types.js";

/**
 * An import in `service.ts` could not be made: its error becomes the module's failure, as when the
 * module itself throws.
 */
export class ImportedMembersError extends Data.TaggedError("ImportedMembersError")<{
  /** The error `importService` or the check raised. */
  readonly cause: unknown;
}> {}

/** What the evaluator records about an import. */
interface Provenance {
  readonly package: string;
  readonly version: string;
  readonly export: string;
  readonly builtIn?: true;
}

/**
 * Snapshots the members of every import a module exports.
 * @param module - The module's namespace.
 * @param candidate - The module's source file, `src/services/<folder>/service.ts`.
 * @param request - The evaluation's generation.
 * @returns The members as container entries, their manifest references, and, by export name, the
 *   member lists and provenance each import's own snapshot lacks; it fails with
 *   `ImportedMembersError` when an import cannot be made.
 */
export const importedExportsEffect = Effect.fn("Discovery.importedExports")(function* (
  module: Readonly<Record<string, unknown>>,
  candidate: EvaluatorCandidate,
  request: EvaluatorRequest,
) {
  const own = yield* Effect.try({
    try: () => serviceImportsOf(module, candidate.file),
    catch: (cause) => new ImportedMembersError({ cause }),
  });
  const { service, containers } = own;
  yield* bindEvaluatedSiblingsEffect(module, own, candidate, request).pipe(
    Effect.mapError((error) => new ImportedMembersError({ cause: error.cause })),
  );

  const imported = yield* Effect.forEach(containers, (container) =>
    Effect.gen(function* () {
      const value = module[container] as object;
      const provenance = yield* provenanceEffect(value, request.projectRoot);
      const members = yield* Effect.try({
        try: () => importedMembersOf(value, service),
        catch: (cause) => new ImportedMembersError({ cause }),
      });
      const own = members[0]?.packageName ?? "";
      const list = {
        ...importedListsOf(value, service),
        import: {
          ...provenance,
          packageName: own.slice(0, own.indexOf(".")),
          ...needsOf(value, service),
        },
      };
      const snapshots = yield* Effect.forEach(members, (member) =>
        Effect.gen(function* () {
          const snapshot = yield* snapshotDescriptorEffect(
            member.descriptor as SnapshotDescriptorLike,
          );
          const descriptor = {
            ...snapshot,
            metadata: {
              ...(snapshot as { readonly metadata?: object }).metadata,
              import: { ...provenance, packageName: member.packageName },
            },
          };
          return {
            exported: EvaluatorExportSnapshot.make({
              exportName: member.key,
              descriptor,
              container,
            }),
            reference: ReferenceSchema.make({
              generationId: request.generationId,
              descriptorId: snapshot.id,
              kind: snapshot.kind,
              module: candidate.file,
              exportName: member.key,
              container,
            }),
          };
        }),
      );
      return { container, list, snapshots };
    }),
  );

  return {
    exports: imported.flatMap(({ snapshots }) => snapshots.map(({ exported }) => exported)),
    references: imported.flatMap(({ snapshots }) => snapshots.map(({ reference }) => reference)),
    lists: new Map(imported.map(({ container, list }) => [container, list])),
  };
});

/** The import's package, version and export; it fails when the package has its own `relkit`. */
const provenanceEffect = Effect.fn("Discovery.importProvenance")(function* (
  value: object,
  projectRoot: string,
) {
  const state = importStateOf(value);
  const contract = state === undefined ? undefined : exportContractOf(state.exported);
  const provenance: Provenance = {
    package: contract?.package.name ?? state?.packageName ?? "",
    version: contract?.package.version ?? "",
    export: contract?.service ?? "",
    ...(isBuiltInPackage(contract?.package.name ?? "") ? { builtIn: true } : {}),
  };
  const location = state === undefined ? undefined : exportLocationOf(state.exported);
  if (location === undefined || !location.startsWith("file:")) return provenance;
  // The evaluator child runs without the CLI's file-system layer; the reads are captured here.
  const [own, application] = yield* Effect.try({
    try: () => [relkitFrom(dirname(fileURLToPath(location))), relkitFrom(projectRoot)] as const,
    catch: (cause) => new ImportedMembersError({ cause }),
  });
  if (own !== undefined && application !== undefined && own !== application)
    return yield* new ImportedMembersError({
      cause: new ImportRuntimeCopyError({ packageName: provenance.package, copy: dirname(own) }),
    });
  return provenance;
});

/**
 * What the check compares to the application's entries: the contract's needs, the named entries,
 * and the graph nodes of the import's entities under its prefix, which the check adds to the
 * database service it is bound to.
 */
function needsOf(value: object, service: string): Readonly<Record<string, unknown>> {
  const state = importStateOf(value);
  if (state === undefined) return {};
  const contract = exportContractOf(state.exported);
  const requirements = contract?.requirements ?? [];
  const keys = new Set(requirements.map((requirement) => connectionKeyOf(requirement.kind)));
  const entries = Object.fromEntries(
    Object.entries(state.options).filter(([key]) => keys.has(key)),
  );
  const entities = contract?.entities ?? [];
  return {
    requirements,
    entries,
    service,
    drivers: contract?.drivers ?? [],
    ...(entities.length === 0
      ? {}
      : {
          entities: importedEntityNodes(
            entities,
            service,
            contract?.package.name ?? "",
            contract?.package.version ?? "",
          ),
        }),
    ...(typeof state.options["database"] === "string"
      ? { database: state.options["database"] }
      : {}),
    variables: state.variables.map(({ name, source }) => ({ name, source })),
    hooks: hooksOf(state.exported.hooks, contract?.hooks, state.options["hooks"]),
    props: jsonOf(state.props),
  };
}

/** Each hook of the export, whether it is required and whether the application implements it. */
function hooksOf(
  declared: Readonly<Record<string, unknown>>,
  contract: Readonly<Record<string, { readonly required: boolean }>> | undefined,
  given: unknown,
): readonly { readonly word: string; readonly required: boolean; readonly implemented: boolean }[] {
  const implemented = given !== null && typeof given === "object" ? Object.keys(given) : [];
  return Object.keys(contract ?? declared)
    .sort()
    .map((word) => ({
      word,
      required:
        contract?.[word]?.required ?? Reflect.get(Object(declared[word]), "default") === undefined,
      implemented: implemented.includes(word),
    }));
}

/** The props as plain JSON, as the graph stores them; empty when they do not serialize. */
function jsonOf(props: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  try {
    return JSON.parse(JSON.stringify(props)) as Readonly<Record<string, unknown>>;
  } catch {
    return {};
  }
}

/** The real path of the `relkit/package.json` a directory resolves, looking up through parents. */
function relkitFrom(directory: string): string | undefined {
  for (let current = directory; ; current = dirname(current)) {
    const candidate = join(current, "node_modules", "relkit", "package.json");
    if (existsSync(candidate)) return realpathSync(candidate);
    if (dirname(current) === current) return undefined;
  }
}
