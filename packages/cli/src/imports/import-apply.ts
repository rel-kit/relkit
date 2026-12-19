/**
 * Writes what an import command decided through the scaffold transaction (design D23, Labs): one
 * plan of created files, rewritten files and `.env.example` lines, checked for collisions by the
 * plan builder and applied all at once, or rolled back. The post-write project check is deferred,
 * because the import's first migration is written after the files and the check would report it
 * as pending; the commands run that migration step themselves.
 */
import { Effect } from "effect";
import type { AddRequest, AddResult } from "create-relkit/add-types";
import type { ExportEnvVariable } from "relkit/services";
import { cliPromise } from "../cli-errors.js";
import { PlanBuilder } from "../scaffolding/plan-builder.js";
import { applyScaffoldPlan } from "../scaffolding/add-transaction.js";
import type { ProjectDiscovery } from "../scaffolding/project-discovery-types.js";
import type { MountFile } from "./import-mount-files.js";

/**
 * The writes of one import command.
 * @experimental
 */
export interface ImportWrites {
  /** Files to create; an existing file fails the plan with `RELKIT_ADD_COLLISION`. */
  readonly creates: readonly MountFile[];
  /** Files to replace with new text. */
  readonly updates: readonly MountFile[];
  /** `.env.example` lines to add, by variable name; a name already there is kept as it is. */
  readonly env: readonly { readonly name: string; readonly value: string }[];
}

/**
 * Plans and applies the writes in one scaffold transaction.
 * @param discovery - The application, as the scaffold discovered it.
 * @param writes - What to write.
 * @param signal - The invocation's cancellation.
 * @returns The transaction's result: the created and updated files. Fails as `import.apply` with the
 *   scaffold's coded error, after the transaction has rolled back.
 * @experimental
 */
export const applyImportWritesEffect = Effect.fn("Imports.apply")(function* (
  discovery: ProjectDiscovery,
  writes: ImportWrites,
  signal?: AbortSignal,
) {
  return yield* cliPromise("import.apply", async (): Promise<AddResult> => {
    // The builder needs a request; this one only names the project and installs nothing.
    const request: AddRequest = {
      kind: "service",
      name: "import",
      projectRoot: discovery.projectRoot,
      install: false,
      full: false,
      include: [],
    };
    const builder = new PlanBuilder(request, discovery);
    for (const file of writes.creates) await builder.create(file.path, file.content);
    for (const file of writes.updates) await builder.update(file.path, () => file.content);
    for (const line of writes.env) await builder.envExample(line.name, line.value);
    const plan = await builder.finish();
    return applyScaffoldPlan(plan, { deferVerification: true, ...(signal ? { signal } : {}) });
  });
});

/**
 * The `.env.example` line of each variable of a contract that the file does not have yet.
 * @param example - The current `.env.example` text, empty when there is none.
 * @param variables - The contract's variables, under the names the application reads.
 * @returns A line per missing variable: a default of a variable that holds no secret, else empty.
 * @experimental
 */
export function missingEnvLines(
  example: string,
  variables: readonly Pick<ExportEnvVariable, "name" | "default" | "sensitive">[],
): ImportWrites["env"] {
  const present = new Set(example.split(/\r?\n/u).map((line) => line.split("=")[0]!.trim()));
  return variables
    .filter((variable) => !present.has(variable.name))
    .map((variable) => ({
      name: variable.name,
      value:
        variable.sensitive || variable.default === undefined || typeof variable.default === "object"
          ? ""
          : String(variable.default),
    }));
}
