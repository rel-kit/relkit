/**
 * Bundles the production server with esbuild when the CLI runs on Node, where `bun build` is not
 * available. The options mirror the `bun build` invocation: one ES module (or split chunks when
 * a preparation inventory is requested), the same externals, inline source maps in development
 * and minified output otherwise. ES module output that reaches a CommonJS `require` gets one
 * from `createRequire`, which `bun build` provides on its own.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BuildFailure } from "esbuild";
import type { RuntimeAdapterName } from "relkit/runtime";
import { bundleError } from "./bundle-failure.js";

/** Bundle settings shared with the `bun build` path. */
export interface EsbuildBundleInput {
  readonly directory: string;
  readonly root: string;
  readonly development: boolean;
  readonly inventory?: "bun.inputs.json";
  readonly external: readonly string[];
  readonly runtime: RuntimeAdapterName;
}

const REQUIRE_BANNER =
  'import { createRequire as __relkitCreateRequire } from "node:module";\n' +
  "const require = __relkitCreateRequire(import.meta.url);";

/** Characters after which a minified line is broken. */
const LONGEST_LINE = 500;

/**
 * Runs esbuild for one staged server.
 * @param input - Staged directory, resolution root and bundle options.
 * @returns Completion.
 * @throws BundleError with a cause for each error esbuild found.
 */
export async function bundleWithEsbuild(input: EsbuildBundleInput): Promise<void> {
  const { build } = await import("esbuild");
  const result = await build({
    absWorkingDir: input.root,
    entryPoints: [join(input.directory, "index.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    target: input.runtime === "node" ? "node22" : "esnext",
    // Bun builds keep Bun's export conditions; `bun:*` modules stay external either way.
    conditions: input.runtime === "bun" ? ["bun"] : [],
    external: [...input.external, "bun", "bun:*"],
    banner: { js: REQUIRE_BANNER },
    sourcemap: input.development ? "inline" : false,
    minify: !input.development,
    // Node prints the line that threw before the error. In a server of a few long lines it fills the
    // pipe of a container's log, and the error after it is lost.
    lineLimit: LONGEST_LINE,
    metafile: input.inventory !== undefined,
    logLevel: "silent",
    ...(input.inventory === undefined
      ? { outfile: join(input.directory, "index.js") }
      : { splitting: true, outdir: input.directory }),
  }).catch((error: unknown) => {
    throw locatedError(error);
  });
  if (input.inventory !== undefined && result.metafile !== undefined)
    await writeFile(join(input.directory, input.inventory), JSON.stringify(result.metafile));
}

/** esbuild lists what it found on the error it rejects with; any other error stays as it is. */
function locatedError(error: unknown): unknown {
  if (!isBuildFailure(error)) {
    return error;
  }

  return bundleError(
    error.errors.map(({ text, location }) => ({
      message: text,
      ...(location === null
        ? {}
        : { where: { file: location.file, line: location.line, column: location.column + 1 } }),
    })),
  );
}

function isBuildFailure(error: unknown): error is BuildFailure {
  return error instanceof Error && "errors" in error && Array.isArray(error.errors);
}
