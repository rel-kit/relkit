/**
 * Creates an installed project exclusively from packed release packages.
 * Existing packing/registry utilities are finite foreign adapters; this scope
 * waits for their settlement and owns the registry. The returned temporary root
 * is retained as benchmark evidence and never resolves framework workspace links.
 */
import { composeServices } from "./compose-services.js";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import {
  loadReleaseTarballs,
  readManifests,
  startRegistry,
} from "../pack-and-smoke-create-relkit-pack.js";
import { runCommand } from "../pack-and-smoke-create-relkit-support.js";
import { ownedNativePromise } from "@relkit/cli/tooling";
import { packBaselineArtifacts } from "./packed-artifacts.js";

/**
 * Packs the candidate and prepares one fresh installed project.
 * @param repository - Framework checkout used only for producing tarballs.
 * @param examples - Generated route policy; absence uses protected live graph proof.
 * @param artifactDirectory - Optional previously packed release closure, reused without rebuilding.
 * @param template - Public starter template to create.
 * @param extraRoots - Workspace packages packed in addition to the creation closure.
 * @returns The outside-workspace fixture and registry identity in the caller Scope.
 * @remarks Packing utilities lack cancellation; the adapter joins their physical
 * settlement on interruption rather than detaching writes or children.
 */
export const preparePackedFixture = Effect.fn("ReadinessBenchmark.preparePacked")(function* (
  repository: string,
  examples: "examples" | "no-examples" = "examples",
  artifactDirectory?: string,
  template = "minimal",
  extraRoots: readonly string[] = [],
) {
  const temporary = yield* ownedNativePromise("benchmark.temporary", () =>
    mkdtemp(join(tmpdir(), "relkit-readiness-")),
  );
  const manifests = yield* ownedNativePromise("benchmark.manifests", () =>
    readManifests(repository),
  );
  let tarballs: Map<string, string>;
  if (artifactDirectory === undefined)
    tarballs = yield* packBaselineArtifacts(temporary, manifests, extraRoots);
  else
    tarballs = yield* ownedNativePromise("benchmark.loadArtifacts", () =>
      loadReleaseTarballs(resolve(artifactDirectory)),
    );
  const server = yield* Effect.acquireRelease(
    ownedNativePromise("benchmark.registry", () => startRegistry(temporary, tarballs, manifests)),
    (server) => Effect.promise(() => server.stop(true)),
  );
  const registry = `http://127.0.0.1:${server.port}`;
  const version = manifests.get("create-relkit")?.manifest.version;
  if (version === undefined)
    return yield* Effect.die(new Error("Packed application version is absent"));
  const cliVersion = manifests.get("@relkit/cli")?.manifest.version;
  if (cliVersion === undefined) return yield* Effect.die(new Error("Packed CLI version is absent"));
  yield* installPackedGenerator(
    temporary,
    { "@relkit/cli": cliVersion, "create-relkit": version },
    registry,
  );
  const projectRoot = yield* createPackedProject(
    temporary,
    registry,
    "readiness-baseline",
    examples,
    template,
  );
  // A template with stores ships compose.yaml; its services run before the first start.
  yield* composeServices(projectRoot);
  return {
    temporary,
    projectRoot,
    version,
    registry,
    template,
    examples,
    artifacts: [...tarballs.entries()].map(([name, path]) => ({ name, path })),
  };
});

/**
 * Creates one independently installed project from the already packed registry.
 * @param temporary - Benchmark-owned parent containing the installed generator.
 * @param registry - Scoped private registry serving the candidate tarballs.
 * @param name - Unique project and directory name for this evidence attempt.
 * @param examples - Generated readiness route policy.
 * @param template - Public starter template to create.
 * @returns The absolute outside-workspace project root after preparation succeeds.
 */
export const createPackedProject = Effect.fn("ReadinessBenchmark.createPackedProject")(function* (
  temporary: string,
  registry: string,
  name: string,
  examples: "examples" | "no-examples",
  template = "minimal",
) {
  const cache = join(temporary, "cache");
  yield* ownedNativePromise("benchmark.create", () =>
    runCommand(
      [
        join(temporary, "node_modules/.bin/create-relkit"),
        name,
        "--template",
        template,
        "--install",
        "--no-git",
        `--${examples}`,
        "--json",
      ],
      temporary,
      registry,
      cache,
    ),
  );
  return resolve(temporary, name);
});

/**
 * Installs the packed generator with isolated registry resolution and cache.
 * @param temporary - Outside-workspace parent owned by this benchmark.
 * @param dependencies - Exact CLI and generator versions.
 * @param registry - Owned local registry serving verified tarballs.
 * @returns Completion after finite installation settles, including interruption.
 */
const installPackedGenerator = Effect.fn("ReadinessBenchmark.installGenerator")(function* (
  temporary: string,
  dependencies: Record<string, string>,
  registry: string,
) {
  yield* ownedNativePromise("benchmark.parentManifest", () =>
    writeFile(
      join(temporary, "package.json"),
      JSON.stringify({
        name: "relkit-readiness-parent",
        private: true,
        type: "module",
        dependencies,
      }) + "\n",
    ),
  );
  const cache = join(temporary, "cache");
  yield* ownedNativePromise("benchmark.installGenerator", () =>
    runCommand(
      ["install", "--force", "--no-cache", "--registry", registry],
      temporary,
      registry,
      cache,
    ),
  );
});
