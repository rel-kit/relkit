/**
 * Bundles the staged server: `bun build` as a subprocess on Bun, esbuild in process on Node
 * (see `build-bundle-esbuild.ts`).
 */
import { join } from "node:path";
import { Effect } from "effect";
import { cliAdapterError, cliPromise } from "../cli-errors.js";
import { runtime as cliRuntime } from "../runtime/index.js";
import { bundleWithEsbuild } from "./build-bundle-esbuild.js";
import { bunBundleError } from "./bundle-failure.js";
import type { ProcessCapabilities } from "../services/process.types.js";
import { HTTP_TRANSPORT_REQUIREMENTS } from "relkit/runtime-hono/transports";
import type { RuntimeAdapterName } from "relkit/runtime";

/** Bundlers `relkit build` can run. */
export type Bundler = "bun" | "esbuild";

/** @returns `bun` on Bun, where `bun build` is available, and esbuild on Node. */
export function defaultBundler(): Bundler {
  return cliRuntime.name === "bun" ? "bun" : "esbuild";
}

/**
 * Bundles one emitted server and preserves the native diagnostic on failure.
 * @param processes - Scoped process owner captured by the build service.
 * @param directory - Staged server directory with its consumer module link.
 * @param root - Consuming project resolution context.
 * @param development - Whether to retain inline source maps.
 * @param inventory - Prepared capsule inventory filename and chunk selection.
 * @param external - Selected packages left external by the bundler.
 * @param runtime - Bundle target; Node bundles resolve Node built-ins instead of Bun's.
 * @param bundler - `bun build` (the default on Bun) or esbuild (the default on Node).
 * @returns Completion after the child and output readers have physically settled.
 */
export const runBundleProcess = Effect.fn("Project.bundleProcess")(function* (
  processes: ProcessCapabilities,
  directory: string,
  root: string,
  development: boolean,
  inventory?: "bun.inputs.json",
  external: readonly string[] = [],
  runtime: RuntimeAdapterName = "bun",
  bundler: Bundler = defaultBundler(),
) {
  const externalPackages = new Set([
    ...external,
    ...HTTP_TRANSPORT_REQUIREMENTS.map((entry) => entry.package),
    "@relkit/langchain",
    // The email engine: optional peers that only an application with an email installs and loads.
    "react",
    "react-dom",
    "react-email",
    // The PDF engine reads its WASM from its own folder, so it is installed, never bundled.
    "takumi-pdf",
  ]);
  const optionalLeaves = [
    "relkit/runtime-hono/mcp",
    "relkit/runtime-hono/ag-ui",
    "relkit/runtime-hono/scalar",
  ];
  const externals = [
    ...[...externalPackages].flatMap((name) => [name, `${name}/*`]),
    ...optionalLeaves,
  ];
  if (bundler === "esbuild")
    return yield* cliPromise("build.bundle", () =>
      bundleWithEsbuild({
        directory,
        root,
        development,
        external: externals,
        runtime,
        ...(inventory === undefined ? {} : { inventory }),
      }),
    );
  const child = yield* processes.run({
    command: process.execPath,
    args: [
      "build",
      `--target=${runtime}`,
      "--format=esm",
      ...externals.map((name) => `--external=${name}`),
      // `--production` minifies and compiles JSX (email and PDF templates) for React's production
      // runtime; `--minify` alone emits `jsxDEV`, which `react/jsx-dev-runtime` leaves undefined when
      // the server runs with NODE_ENV=production. `--env=disable` keeps NODE_ENV read at run time.
      ...(development ? ["--sourcemap=inline"] : ["--production", "--sourcemap=none"]),
      "--env=disable",
      ...(inventory === undefined ? [] : [`--metafile=${join(directory, inventory)}`]),
      ...(inventory === undefined
        ? [`--outfile=${join(directory, "index.js")}`]
        : ["--splitting", `--outdir=${directory}`]),
      join(directory, "index.ts"),
    ],
    cwd: root,
  });
  if (child.exitCode !== 0)
    return yield* cliAdapterError(
      "build.bundle",
      bunBundleError(child.stderr.trim() || child.stdout.trim(), child.exitCode),
    );
});
