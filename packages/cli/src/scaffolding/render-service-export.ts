/**
 * Plans `relkit add service <name> --export` (Labs): the service, one function that reads its props
 * and calls its hook, `props.ts`, the hook and `export.ts`, and the line of `src/index.ts` that
 * re-exports it. The sources match the package template of `create-relkit --export`; the
 * generator transaction owns publication and failure restoration.
 */

import { dirname, join, relative } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { domainError, scaffoldErrors } from "create-relkit/generator-errors";
import type { NormalizedArtifactName } from "./add-name.js";
import type { PlanBuilder } from "./plan-builder.js";

/** The entry module of a package, which re-exports each exported service. */
const ENTRY = "src/index.ts";

/** Bindings `export.ts` imports besides the service, which the service's own binding cannot reuse. */
const TAKEN = new Set(["exportService", "formatName", "props"]);

/** Header comment of an entry module the scaffold creates. */
const ENTRY_HEADER =
  "/** The package's entry module: one line per exported service, under the service's name. */\n";

/**
 * Plans an exported service's sources beside its new `service.ts`.
 * @param builder - Per-request planning owner with declaration-only discovery.
 * @param domain - The new service's normalized name.
 * @param servicePath - Project-relative `service.ts` path chosen for the project's layout.
 * @returns Lazy completion after every source and the entry module line are planned.
 * @experimental
 */
export const renderExportedServiceEffect = Effect.fn("Scaffold.renderExportedService")(
  function* (builder: PlanBuilder, domain: NormalizedArtifactName, servicePath: string) {
    const folder = dirname(servicePath);
    const service = domain.identifier;
    // The check and the library build read `src/services/<name>/export.ts`, the grouped layout.
    if (!servicePath.startsWith("src/services/"))
      return yield* domainError(
        new AddScaffoldError(
          ADD_FAILURE_CODES.usage,
          "--export needs the grouped layout, with services under src/services. Run relkit migrate layout first.",
        ),
      );
    if (TAKEN.has(service))
      return yield* domainError(
        new AddScaffoldError(
          ADD_FAILURE_CODES.usage,
          `export.ts already imports a binding named ${service}. Give the service another name.`,
        ),
      );
    for (const [path, content] of exportedServiceSources(service))
      yield* builder.createEffect(`${folder}/${path}`, content);
    const specifier = `./${relative("src", folder).replaceAll("\\", "/")}/export.js`;
    const line = `export { default as ${service} } from "${specifier}";`;
    const fs = yield* GeneratorFileSystem;
    if ((yield* fs.metadata(join(builder.discovery.projectRoot, ENTRY))) === undefined)
      yield* builder.createEffect(ENTRY, `${ENTRY_HEADER}${line}\n`);
    else
      yield* builder.updateEffect(ENTRY, (source) =>
        source.includes(line) ? source : `${source.trimEnd()}\n${line}\n`,
      );
  },
  (effect) =>
    observeExecution("generator", "planning.renderExportedService", scaffoldErrors(effect)),
);

/**
 * The sources of an exported service, by path inside its folder.
 * @param service - The service's binding, which also names its descriptors and hooks.
 * @returns `service.ts`, the function, `props.ts`, the hook and `export.ts`, in that order.
 * @experimental
 */
export function exportedServiceSources(service: string): ReadonlyArray<readonly [string, string]> {
  return [
    [
      "service.ts",
      `/** Declares the ${service} service, which export.ts exports for other RelKit applications. */
import { defineService } from "relkit/services";

export const ${service} = defineService({ functions: ["${service}.greet"] });
`,
    ],
    [
      "functions/greet.function.ts",
      `/** Greets a name with the importer's props and its formatName hook. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const greet = defineFunction({
  input: z.object({ name: z.string().min(1) }),
  output: z.object({ message: z.string() }),
  dependencies: { hooks: ["${service}.formatName"] },
  handler: async ({ name }, context) => {
    const shown = await context.hooks.${service}.formatName({ name });
    return { message: \`\${context.props.greeting}, \${shown}, from \${context.props.appName}!\` };
  },
});
`,
    ],
    [
      "props.ts",
      `/** The values an importing application supplies to ${service}, read as \`context.props\`. */
import { z } from "zod";

export const props = z.object({
  greeting: z.string().default("Hello"),
  appName: z.string(),
});
`,
    ],
    [
      "hooks/format-name.hook.ts",
      `/** A hook the importing application may write; without one, its default runs. */
import { exportService } from "relkit/services";
import { z } from "zod";

export const formatName = exportService.hook({
  description: "Returns the name as the greeting shows it.",
  input: z.object({ name: z.string() }),
  output: z.string(),
  default: ({ name }) => name,
});
`,
    ],
    [
      "export.ts",
      `/** Exports the ${service} service for other RelKit applications to import. */
import { exportService } from "relkit/services";
import { formatName } from "./hooks/format-name.hook.js";
import { props } from "./props.js";
import { ${service} } from "./service.js";

export default exportService(${service}, {
  description: "Greets a name for the importing application.",
  props,
  hooks: { formatName },
  dev: { props: { appName: "dev" } },
});
`,
    ],
  ];
}
