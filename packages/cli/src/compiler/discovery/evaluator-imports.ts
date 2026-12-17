/**
 * The members of an imported service as the evaluator snapshots them (design D8, Labs). A
 * `service.ts` export made by `importService` holds no member of its own; its members are instances
 * of the export's, made here under the folder's service name. Each is snapshotted as an entry of the
 * import's export, `module.<export>["<kind>:<word>"]`, which is how the generated manifest reaches and
 * binds it.
 */
import { camelCaseSegment } from "relkit/contracts";
import { importedListsOf, importedMembersOf, isImportedService } from "relkit/services";
import { Effect } from "effect";
import {
  EvaluatorExportSnapshot,
  EvaluatorManifestReference as ReferenceSchema,
} from "./evaluator-protocol-schema.js";
import type {
  EvaluatorCandidate,
  EvaluatorManifestReference,
  EvaluatorModuleResult,
  EvaluatorRequest,
} from "./evaluator-protocol.types.js";
import { snapshotDescriptorEffect } from "./evaluator-snapshot.js";
import type { SnapshotDescriptorLike } from "./evaluator-snapshot.types.js";

/**
 * Snapshots the members of every import a module exports.
 * @param module - The module's namespace.
 * @param candidate - The module's source file, `src/services/<folder>/service.ts`.
 * @param request - The evaluation's generation.
 * @returns The members as container entries, their manifest references, and the member lists of
 *   each import by its export name, which its own snapshot lacks.
 */
export const importedExportsEffect = Effect.fn("Discovery.importedExports")(function* (
  module: Readonly<Record<string, unknown>>,
  candidate: EvaluatorCandidate,
  request: EvaluatorRequest,
) {
  const exports: EvaluatorModuleResult["exports"][number][] = [];
  const references: EvaluatorManifestReference[] = [];
  const lists = new Map<string, Readonly<Record<string, readonly string[]>>>();
  const segments = candidate.file.replaceAll("\\", "/").split("/");
  const service = camelCaseSegment(segments.at(-2) ?? "");
  for (const container of Object.keys(module).sort()) {
    const value = module[container];
    if (!isImportedService(value)) continue;
    const members = yield* Effect.try({
      try: () => importedMembersOf(value, service),
      catch: (cause) => cause,
    }).pipe(Effect.orDie);
    lists.set(container, importedListsOf(value, service));
    for (const member of members) {
      const descriptor = yield* snapshotDescriptorEffect(
        member.descriptor as SnapshotDescriptorLike,
      );
      exports.push(EvaluatorExportSnapshot.make({ exportName: member.key, descriptor, container }));
      references.push(
        ReferenceSchema.make({
          generationId: request.generationId,
          descriptorId: descriptor.id,
          kind: descriptor.kind,
          module: candidate.file,
          exportName: member.key,
          container,
        }),
      );
    }
  }
  return { exports, references, lists };
});
