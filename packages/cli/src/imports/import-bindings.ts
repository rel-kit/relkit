/**
 * Binds each requirement of an export's contract to an application entry (design D10 and D23,
 * Labs), from the entries `relkit.config.ts` declares, read without loading it. The rule is the one
 * `importService`'s option types follow: no entry fits, the import fails with the contract's
 * message; one entry, or `default` among several, fits without writing anything; several need a
 * choice, from the requirement's flag, else a question, else a coded failure that lists them.
 */
import { Effect } from "effect";
import type { ExportContract } from "relkit/services";
import type { DiscoveredProfile } from "../scaffolding/project-discovery-types.js";
import { IMPORT_COMMAND_CODES, importFailure } from "./import-codes.js";
import type { ImportAsker } from "./import-prompts.js";
import { REQUIREMENT_FLAGS } from "./import-request.js";

/** The option key and entry capability of each requirement kind the command binds. */
const KINDS: Readonly<
  Record<string, { readonly key: string; readonly capability: DiscoveredProfile["capability"] }>
> = {
  database: { key: "database", capability: "database" },
  cache: { key: "cache", capability: "cache" },
  storage: { key: "bucket", capability: "bucket" },
  jobs: { key: "job", capability: "job" },
  events: { key: "event", capability: "event" },
  email: { key: "email", capability: "email" },
  model: { key: "model", capability: "model" },
};

/**
 * One requirement's fit: the entries that can serve it and the option key that names one.
 * @experimental
 */
export interface RequirementFit {
  /** The requirement kind, such as `storage`. */
  readonly kind: string;
  /** The `importService` option key, such as `bucket`. */
  readonly key: string;
  /** The names of the entries that can serve it, sorted. */
  readonly entries: readonly string[];
  /** Whether the import must name one: several fit and none is `default`. */
  readonly choose: boolean;
}

/**
 * The entries that fit each requirement the command binds. Realtime has no entry the command can
 * read, so the check reports it.
 * @param contract - The export's contract.
 * @param profiles - The application's entries, read from `relkit.config.ts`.
 * @returns One fit per bound requirement kind.
 * @experimental
 */
export function requirementFits(
  contract: ExportContract,
  profiles: readonly DiscoveredProfile[],
): readonly RequirementFit[] {
  return contract.requirements.flatMap(({ kind }) => {
    const row = KINDS[kind];
    if (row === undefined) return [];
    const entries = [
      ...new Set(
        profiles
          .filter((profile) => profile.capability === row.capability)
          // A database entry must run a driver the export supports; an unknown adapter is kept.
          .filter(
            (profile) =>
              kind !== "database" ||
              profile.adapter === undefined ||
              !["sqlite", "postgres", "mysql", "mongo"].includes(profile.adapter) ||
              contract.drivers.includes(profile.adapter),
          )
          .map((profile) => profile.name),
      ),
    ].sort();
    return [
      { kind, key: row.key, entries, choose: entries.length > 1 && !entries.includes("default") },
    ];
  });
}

/**
 * Chooses the entry of each requirement that needs one, for a new import or `--update`.
 * @param folder - The import's folder, for messages.
 * @param contract - The export's contract.
 * @param profiles - The application's entries.
 * @param given - The entries the flags name, by requirement kind.
 * @param written - The option keys the import already sets, for `--update`; they are kept.
 * @param asker - The terminal's questions; undefined headless.
 * @returns The option keys to write with the entry each names. Fails with
 *   `RELKIT_SERVICE_IMPORT_REQUIREMENT` when no entry fits, `RELKIT_ADD_USAGE` when a flag names
 *   one that does not, and `RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED` when a choice is missing headless.
 * @experimental
 */
export const chooseEntriesEffect = Effect.fn("Imports.chooseEntries")(function* (
  folder: string,
  contract: ExportContract,
  profiles: readonly DiscoveredProfile[],
  given: Readonly<Record<string, string>>,
  written: ReadonlySet<string>,
  asker: ImportAsker | undefined,
) {
  const chosen: Record<string, string> = {};
  for (const fit of requirementFits(contract, profiles)) {
    const flag = REQUIREMENT_FLAGS[fit.kind as keyof typeof REQUIREMENT_FLAGS];
    const named = given[fit.kind];
    if (fit.entries.length === 0)
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.requirement,
          contract.messages[fit.kind] ??
            `${contract.service} needs a ${fit.kind} provider. Add one to relkit.config.ts.`,
        ),
      );
    if (named !== undefined) {
      if (!fit.entries.includes(named))
        return yield* Effect.fail(
          importFailure(
            IMPORT_COMMAND_CODES.usage,
            `--${flag} ${named} is not a ${fit.kind} entry that ${folder} can use. Entries that fit: ${fit.entries.join(", ")}.`,
          ),
        );
      chosen[fit.key] = named;
      continue;
    }
    if (!fit.choose || written.has(fit.key)) continue;
    if (asker === undefined)
      return yield* Effect.fail(
        importFailure(
          IMPORT_COMMAND_CODES.choiceRequired,
          `${folder} needs a ${fit.kind} entry, and several fit: ${fit.entries.join(", ")}. Pass --${flag} <entry>.`,
        ),
      );
    chosen[fit.key] = yield* asker.choose(
      `Which ${fit.kind} entry should ${folder} use?`,
      fit.entries,
    );
  }

  return chosen;
});
