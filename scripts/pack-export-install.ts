/** Installs selected public entries through the existing isolated package manager and exact archive registry. */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { consumerRegistry } from "./consumer-registry.js";
import { consumerInstallCommand } from "./consumer-install-command.js";
import { readManifests, readPackedManifest } from "./pack-and-smoke-create-relkit-pack.js";
import { exportNative } from "./pack-export-native.js";
import type { ExportCommand } from "./pack-export.types.js";
import { consumerInputFailure } from "./consumer-installation-native.js";

/**
 * Captures the existing registry, packed native pins and command authority within the caller's Scope.
 * @param run - Existing finite child owner with joined output and shutdown.
 * @param temporary - Outer acceptance root owning the private registry and cache.
 * @param repository - Read-only workspace identities used to reject first-party registry fallback.
 * @param tarballs - Exact required archives.
 * @returns An installation operation borrowing the registry until the enclosing Scope closes; a
 * production install selects only the named packages, without their peers or development dependencies.
 */
export const makeExportInstaller = Effect.fn("ExportSmoke.installer")(function* (
  run: ExportCommand,
  temporary: string,
  repository: string,
  tarballs: Map<string, string>,
) {
  const context = yield* exportInstallContext(temporary, repository, tarballs);
  return (root: string, names: readonly string[], production = false) =>
    installSelection(run, context, root, names, production);
});

/** Keeps candidate metadata and registry lifetime with the outer export acceptance owner. */
const exportInstallContext = Effect.fn("ExportSmoke.installContext")(function* (
  temporary: string,
  repository: string,
  tarballs: Map<string, string>,
) {
  const source = yield* exportNative("registry.manifests", () => readManifests(repository));
  const registry = yield* consumerRegistry(temporary, tarballs, source);
  const manifests = new Map<string, Awaited<ReturnType<typeof readPackedManifest>>>();
  for (const [name, archive] of tarballs)
    manifests.set(name, yield* exportNative("packed.manifest", () => readPackedManifest(archive)));
  return {
    registry: registry.url,
    cache: join(temporary, "install-cache"),
    manifests,
  };
});

/** Selects exact native peers from packed declarations and delegates transitive layout to Bun. */
const installSelection = Effect.fn("ExportSmoke.installSelection")(function* (
  run: ExportCommand,
  context: Effect.Success<ReturnType<typeof exportInstallContext>>,
  root: string,
  names: readonly string[],
  production: boolean,
) {
  const dependencies: Record<string, string> = {};
  for (const name of names) {
    const manifest = context.manifests.get(name);
    if (manifest === undefined)
      return yield* consumerInputFailure("export.selection", `Missing packed selection ${name}`);
    Object.assign(dependencies, production ? {} : manifest.peerDependencies, {
      [name]: manifest.version,
    });
  }
  yield* exportNative("selected.release-copy", () =>
    rm(join(root, "node_modules"), { recursive: true, force: true }),
  );
  yield* writeSelection(root, dependencies);
  const command = yield* consumerInstallCommand(
    "bun-isolated",
    { name: "public-exports", dependencies, devDependencies: {}, production },
    root,
    context.registry,
    context.cache,
  );
  yield* run({ ...command, args: [...command.args, "--ignore-scripts"] });
});

/** Writes the manifest of the selected public exports and their SDKs. */
const writeSelection = Effect.fn("ExportSmoke.selectionManifest")(function* (
  root: string,
  dependencies: Readonly<Record<string, string>>,
) {
  yield* exportNative("selected.manifest", async () => {
    await mkdir(root, { recursive: true });
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({
        private: true,
        type: "module",
        dependencies,
      }),
    );
  });
});
