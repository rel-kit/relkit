/**
 * The checks an import passes when its `service.ts` loads (design D6, D7 and D20, Labs): its props
 * match the export's schema and every hook without a default has an implementation. `relkit check`
 * evaluates `service.ts` and the server loads it at startup, so both stop at the same coded error,
 * before any handler runs.
 */
import { Cause, Effect, Exit } from "effect";
import { SchemaValidatorLive } from "../schema/standard-schema-effect.js";
import { exportContractOf } from "./export-contract.js";
import { resolveExportPropsEffect } from "./export-props.js";
import type { ExportedServiceAny, ExportHookAny } from "./export-service.types.js";
import { ImportValueError } from "./import-runtime.js";

/**
 * Checks an import's options against its export.
 * @param exported - The export.
 * @param options - The options given to `importService`.
 * @throws ImportValueError with `RELKIT_SERVICE_IMPORT_PROPS_INVALID` for props the schema rejects,
 *   or `RELKIT_SERVICE_IMPORT_HOOK_MISSING` for a required hook without an implementation.
 * @experimental
 */
export function checkImportOptions(
  exported: ExportedServiceAny,
  options: Readonly<Record<string, unknown>>,
): void {
  const name = exportContractOf(exported)?.package.name ?? exported.service.id;
  const given = options["props"] as Readonly<Record<string, unknown>> | undefined;
  const exit = Effect.runSyncExit(
    resolveExportPropsEffect(exported, given).pipe(Effect.provide(SchemaValidatorLive)),
  );
  if (Exit.isFailure(exit)) {
    const cause = Cause.squash(exit.cause);
    const where = cause instanceof Error ? cause.message.replace(/^.* are invalid at /u, "") : "";
    throw new ImportValueError({
      code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID",
      detail: `The props given to ${name} are invalid at ${where} Fix props in its importService call.`,
    });
  }
  const hooks = (options["hooks"] ?? {}) as Readonly<Record<string, unknown>>;
  for (const [word, hook] of Object.entries(
    exported.hooks as Readonly<Record<string, ExportHookAny>>,
  ))
    if (hook.default === undefined && hooks[word] === undefined)
      throw new ImportValueError({
        code: "RELKIT_SERVICE_IMPORT_HOOK_MISSING",
        detail: `${name} requires the hook ${word}, which has no default. Add hooks.${word} to its importService call.`,
      });
}
