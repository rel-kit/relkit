/**
 * Bundles the browser entries of @relkit/client and the browser halves of the push adapters, and
 * reports every import they reach that a browser must not load.
 */
import { relative, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

/** Browser entries: everything a frontend imports, not the Bun-only server helpers. */
export const browserEntries = [
  "src/index.ts",
  "src/react/index.ts",
  "src/jobs/index.ts",
  "src/tanstack-query.ts",
  "../../integrations/packages/fcm/src/client/index.ts",
  "../../integrations/packages/onesignal/src/client/index.ts",
] as const;

/** Peers a frontend installs itself; they are not part of the client's own code. */
const external = [
  "react",
  "react-dom",
  "@tanstack/react-query",
  "@tanstack/query-core",
  "firebase/*",
];

/** The Effect runtime, Node's modules, and the server half of a push adapter. */
const FORBIDDEN =
  /^effect(\/.*)?$|^@effect\/|^(node|bun):|^\.\.\/runtime\/|^\.\.\/(fcm|onesignal)\.js$/;

/** One import found while bundling that a browser must not load. */
export interface ForbiddenImport {
  readonly specifier: string;
  readonly importer: string;
}

/**
 * Bundles the browser entries for a browser target and collects each module that imports Effect, a
 * `node:` or `bun:` module or an adapter's server half, directly or through a dependency such as
 * `relkit`.
 * @returns The forbidden imports, the bundle size in bytes and the bundled module count.
 */
export async function analyzeBrowserBundle(): Promise<{
  readonly forbiddenImports: readonly ForbiddenImport[];
  readonly bytes: number;
  readonly modules: number;
}> {
  const forbiddenImports: ForbiddenImport[] = [];
  const modules = new Set<string>();
  const result = await Bun.build({
    entrypoints: browserEntries.map((entry) => resolve(root, entry)),
    target: "browser",
    format: "esm",
    splitting: true,
    minify: true,
    external,
    throw: false,
    plugins: [
      {
        name: "forbidden-import-probe",
        setup(build) {
          build.onResolve({ filter: FORBIDDEN }, (args) => {
            forbiddenImports.push({
              specifier: args.path,
              importer: relative(resolve(root, "../.."), args.importer),
            });
            return undefined;
          });
          build.onLoad({ filter: /.*/ }, (args) => {
            modules.add(args.path);
            return undefined;
          });
        },
      },
    ],
  });
  if (!result.success) throw new AggregateError(result.logs, "The browser entries did not bundle.");
  const bytes = result.outputs.reduce((total, output) => total + output.size, 0);
  return { forbiddenImports, bytes, modules: modules.size };
}

if (import.meta.main) {
  const report = await analyzeBrowserBundle();
  console.log(
    `@relkit/client browser bundle: ${report.modules} modules, ${(report.bytes / 1024).toFixed(1)} KiB minified.`,
  );
  if (report.forbiddenImports.length > 0) {
    for (const entry of report.forbiddenImports)
      console.error(`${entry.importer} -> ${entry.specifier}`);
    process.exitCode = 1;
  }
}
