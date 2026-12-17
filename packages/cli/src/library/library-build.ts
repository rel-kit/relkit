/**
 * The library build of a package with an exported service (design D20, Labs): after the check it
 * requires `relkit` as a peer dependency, compiles `src` without the development host into the
 * staging folder, checks the built imports, assembles each export's contract, embeds it in the built
 * `export.ts`, writes it to `.relkit/generated/contract.json`, replaces `dist/` last, and returns the
 * summary `relkit build` prints. The staging folder is removed whether the build passes or fails, and
 * `dist/` is left as it was until every step has passed.
 */
import { dirname, join } from "node:path";
import { Effect, Option } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import { createDiagnostic } from "relkit/diagnostics";
import type { ExportContract } from "relkit/services";
import { cliAdapterError } from "../cli-errors.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import type { BuildResult } from "../commands/build.types.js";
import { exportContract, sortKeys } from "./library-contract.js";
import {
  compileLibraryEffect,
  embedContractEffect,
  libraryStaging,
  publishLibraryEffect,
  writeEntryEffect,
} from "./library-emit.js";
import { memberModulesOf, type LibraryGraph } from "./library-graph.js";
import { checkLibraryImportsEffect } from "./library-imports.js";
import { probeExportsEffect } from "./library-probe.js";
import { librarySummary } from "./library-summary.js";
import { serviceVariablesEffect } from "./library-variables.js";

/** One exported service: its folder, its name in code and its `export.ts`. */
export interface LibraryExport {
  readonly folder: string;
  /** The camelCase name the entry module and the contract use. */
  readonly name: string;
  readonly file: string;
}

/**
 * The exported services of a project; empty for an application.
 * @param projectRoot - Absolute project root.
 * @returns Each exported service.
 */
export const exportFilesEffect = Effect.fn("Library.exportFiles")(function* (projectRoot: string) {
  const files = yield* CliFileSystem;
  const found = yield* files.files(projectRoot, ["src/services/*/export.ts"]);

  return found.map((file): LibraryExport => {
    const folder = file.split("/")[2] ?? "";
    return { folder, name: camelCaseSegment(folder), file };
  });
});

/** A `package.json` as the build reads it. */
interface PackageManifest {
  readonly name?: string;
  readonly version?: string;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

/**
 * Builds the library of a checked package.
 * @param options - The project root, the checked graph as the check wrote it, and the exports.
 * @returns The build result, with `dist/` as its directory and the summary to print.
 */
export const buildLibraryEffect = Effect.fn("Library.build")(function* (options: {
  readonly projectRoot: string;
  readonly graphText: string;
  readonly exports: readonly LibraryExport[];
}) {
  const { projectRoot, exports } = options;
  const files = yield* CliFileSystem;
  const manifest = yield* parsed<PackageManifest>(
    "package.json",
    yield* files.readText(join(projectRoot, "package.json")),
  );
  if (manifest.peerDependencies?.["relkit"] === undefined) return peerFailure(projectRoot);
  const graph = yield* parsed<LibraryGraph>("the checked graph", options.graphText);
  const staging = libraryStaging(projectRoot);

  return yield* writeLibraryEffect({ projectRoot, graph, manifest, exports }).pipe(
    Effect.ensuring(files.remove(staging).pipe(Effect.ignore)),
  );
});

/** Compiles, checks, embeds and publishes; every write before `dist/` goes to the staging folder. */
const writeLibraryEffect = Effect.fn("Library.write")(function* (options: {
  readonly projectRoot: string;
  readonly graph: LibraryGraph;
  readonly manifest: PackageManifest;
  readonly exports: readonly LibraryExport[];
}) {
  const { projectRoot, graph, manifest, exports } = options;
  const files = yield* CliFileSystem;
  const services = new Map<string, string>();
  for (const { folder } of exports) services.set(folder, yield* serviceIdOf(graph, folder));
  const folders = new Set(services.keys());
  const hostFolders = (yield* files.files(projectRoot, ["src/services/*/service.ts"]))
    .map((file) => file.split("/")[2] ?? "")
    .filter((folder) => !folders.has(folder))
    .map((folder) => `src/services/${folder}`);
  const built = yield* compileLibraryEffect({
    projectRoot,
    excluded: ["src/routes", "src/platform", ...hostFolders],
  });
  const installed = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {}),
  ]);
  yield* checkLibraryImportsEffect({ built, installed });
  const probed = yield* probeExportsEffect({
    projectRoot,
    staging: libraryStaging(projectRoot),
    exports: exports.map(({ name, file }) => [
      name,
      join(built, file.slice(4).replace(/\.ts$/u, ".js")),
    ]),
  });
  const relkitVersion = yield* relkitVersionEffect(projectRoot);
  const contracts: Record<string, ExportContract> = {};
  const skipped: string[] = [];
  for (const { folder, name, file } of exports) {
    const assembled = exportContract({
      graph,
      service: services.get(folder)!,
      exported: new Set(services.values()),
      probed: probed[name]!,
      variables: yield* serviceVariablesEffect(projectRoot, folder),
      packageName: manifest.name ?? "",
      packageVersion: manifest.version ?? "0.0.0",
      relkitVersion,
    });
    contracts[name] = assembled.contract;
    skipped.push(...assembled.skipped);
    const members = memberModulesOf(graph, services.get(folder)!);
    if (members.unplaced.length > 0) return memberFailure(projectRoot, file, members.unplaced);
    yield* embedContractEffect({
      built,
      exportFile: file,
      contract: JSON.stringify(assembled.contract),
      members: members.modules,
    });
  }
  yield* writeEntryEffect({
    projectRoot,
    built,
    exports: exports.map(({ name, file }) => ({ binding: name, file })),
  });
  const text = `${JSON.stringify(sortKeys(contracts), null, 2)}\n`;
  yield* files.writeText(join(projectRoot, ".relkit", "generated", "contract.json"), text);
  yield* publishLibraryEffect({ projectRoot, built });

  return Object.freeze({
    ok: true,
    projectRoot,
    buildDirectory: join(projectRoot, "dist"),
    diagnostics: [],
    artifacts: ["dist", ".relkit/generated/contract.json"],
    library: librarySummary(contracts, [...new Set(skipped)].sort()),
  } satisfies BuildResult);
});

/** Parses JSON, failing with a build error that names what it read. */
function parsed<Value>(what: string, text: string) {
  return Effect.try({
    try: () => JSON.parse(text) as Value,
    catch: () => cliAdapterError("library.read", new Error(`${what} is not valid JSON.`)),
  });
}

/** The stored ID of the service in `src/services/<folder>/service.ts`; a build error without one. */
const serviceIdOf = Effect.fn("Library.serviceId")(function* (graph: LibraryGraph, folder: string) {
  const file = `src/services/${folder}/service.ts`;
  const node = Option.fromNullishOr(
    graph.nodes.find((candidate) => {
      const source = candidate["source"] as { readonly file?: unknown } | undefined;
      return candidate.kind === "service" && source?.file === file;
    }),
  );
  if (Option.isNone(node))
    return yield* Effect.fail(
      cliAdapterError("library.service", new Error(`The check found no service in ${file}.`)),
    );

  return node.value.id;
});

/**
 * The version of the RelKit the package builds against, from the nearest installed `relkit`; its
 * `package.json` is not an export, so it is found on disk.
 */
const relkitVersionEffect = Effect.fn("Library.relkitVersion")(function* (projectRoot: string) {
  const files = yield* CliFileSystem;
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const manifest = join(directory, "node_modules", "relkit", "package.json");
    if (yield* files.exists(manifest)) {
      const read = yield* parsed<{ readonly version?: string }>(
        manifest,
        yield* files.readText(manifest),
      );
      return read.version ?? "unknown";
    }
    if (dirname(directory) === directory) return "unknown";
  }
});

const PEER_MESSAGE =
  "This package exports a service, but package.json has no relkit under peerDependencies. Move relkit to peerDependencies, and keep it in devDependencies so the package's own relkit dev runs.";

/** The build's failure without `relkit` as a peer dependency. */
function peerFailure(projectRoot: string): BuildResult {
  return Object.freeze({
    ok: false,
    projectRoot,
    buildDirectory: join(projectRoot, "dist"),
    diagnostics: [
      createDiagnostic({
        code: "RELKIT_SERVICE_EXPORT_PEER",
        severity: "error",
        message: PEER_MESSAGE,
        file: "package.json",
        line: 1,
        column: 1,
      }),
    ],
    artifacts: [],
  });
}

/** The build's failure for members an importer could not reach: none has a source file. */
function memberFailure(projectRoot: string, file: string, names: readonly string[]): BuildResult {
  return Object.freeze({
    ok: false,
    projectRoot,
    buildDirectory: join(projectRoot, "dist"),
    diagnostics: [
      createDiagnostic({
        code: "RELKIT_SERVICE_EXPORT_MEMBER_UNPLACED",
        severity: "error",
        message: `${names.join(", ")} ${names.length === 1 ? "has" : "have"} no source file, so an application that imports this service could not reach ${names.length === 1 ? "it" : "them"}. Define each member in a file of its own under the service.`,
        file,
        line: 1,
        column: 1,
      }),
    ],
    artifacts: [],
  });
}
