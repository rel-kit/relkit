/**
 * Reads what only the evaluated exports know (design D3, Labs): each built `export.js` is imported in
 * a child process of the same runtime, which writes its description, the JSON Schema of its props and
 * each hook's description, schemas and whether it is required, with the default and literal values
 * of the package's variables from its `relkit.config.ts`. `dev` values and secret defaults are never read.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { cliAdapterError } from "../cli-errors.js";
import { scriptCommand } from "../runtime/index.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProcess } from "../services/process.service.js";

/** What the probe reports for one export. */
export interface ProbedExport {
  readonly description: string | null;
  readonly props: unknown;
  readonly hooks: Readonly<
    Record<
      string,
      {
        readonly description: string;
        readonly required: boolean;
        readonly input: unknown;
        readonly output: unknown;
      }
    >
  >;
  /** The package's variables: the values a literal allows and a default that holds no secret. */
  readonly env: Readonly<
    Record<string, { readonly default?: unknown; readonly values?: readonly unknown[] }>
  >;
}

// Plain JavaScript run by the child; `relkit/schema` resolves from the project's own dependencies.
// The result goes to a file, so output a module prints while it loads cannot spoil it, and the child
// exits once it is written, so a client or timer a module opens cannot keep it alive.
const SCRIPT = `import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { getJsonSchema } from "relkit/schema";
const schema = (value) => {
  const result = getJsonSchema(value);
  return result.ok ? result.schema : null;
};
const app = (await import(pathToFileURL(process.argv[4]).href)).default;
const env = {};
for (const [name, builder] of Object.entries(app?.env?.shape ?? {})) {
  const { values, hasDefault, sensitive } = builder.metadata;
  env[name] = {
    ...(values === undefined ? {} : { values }),
    ...(hasDefault && !sensitive ? { default: builder.getDefault() } : {}),
  };
}
const out = {};
for (const [name, file] of JSON.parse(process.argv[2])) {
  const exported = (await import(pathToFileURL(file).href)).default;
  const hooks = {};
  for (const [word, hook] of Object.entries(exported.hooks ?? {}))
    hooks[word] = {
      description: hook.description,
      required: hook.default === undefined,
      input: schema(hook.input),
      output: schema(hook.output),
    };
  out[name] = {
    description: exported.description ?? null,
    props: exported.props === undefined ? null : schema(exported.props),
    hooks,
    env,
  };
}
writeFileSync(process.argv[3], JSON.stringify(out));
process.exit(0);
`;

/** How long loading every built export may take. */
const PROBE_TIMEOUT = "60 seconds";

/**
 * Probes the built exports.
 * @param options - The project root, the staging folder the probe writes into, and each service's
 *   name with the absolute path of its built `export.js`.
 * @returns What each export declares, by service name; fails when the child fails, times out or an
 *   export is missing from its result.
 */
export const probeExportsEffect = Effect.fn("Library.probe")(function* (options: {
  readonly projectRoot: string;
  readonly staging: string;
  readonly exports: readonly (readonly [name: string, file: string])[];
}) {
  const files = yield* CliFileSystem;
  const processes = yield* CliProcess;
  const script = join(options.staging, "probe.mjs");
  const result = join(options.staging, "probe.json");
  yield* files.writeText(script, SCRIPT);
  // Launched as the evaluator's child is: on Node with the TypeScript hooks, since the probe reads the
  // package's `relkit.config.ts`, and on Bun without loading the package's `.env` files.
  const [command, ...flags] = scriptCommand(script) as [string, ...string[]];
  const output = yield* processes
    .run({
      command,
      args: [
        ...flags,
        JSON.stringify(options.exports),
        result,
        join(options.projectRoot, "relkit.config.ts"),
      ],
      cwd: options.projectRoot,
    })
    .pipe(Effect.timeoutOption(PROBE_TIMEOUT));
  if (Option.isNone(output))
    return yield* failProbe("Loading the built exports took longer than 60 seconds.");
  if (output.value.exitCode !== 0)
    return yield* failProbe(output.value.stderr.trim() || "The export probe failed.");
  const text = yield* files.readText(result);
  const probed = yield* Effect.try({
    try: () => JSON.parse(text) as Readonly<Record<string, ProbedExport>>,
    catch: (cause) => cliAdapterError("library.probe", cause),
  });
  const missing = options.exports.filter(([name]) => probed[name] === undefined);
  if (missing.length > 0)
    return yield* failProbe(`No export was read for ${missing.map(([name]) => name).join(", ")}.`);

  return probed;
});

/** A failed probe. */
function failProbe(message: string) {
  return Effect.fail(cliAdapterError("library.probe", new Error(message)));
}
