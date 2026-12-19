/**
 * The results of a library build that stops before it writes anything (design D20, Labs): a package
 * without `relkit` as a peer dependency, and members an importing application could not reach.
 */
import { join } from "node:path";
import { createDiagnostic } from "relkit/diagnostics";
import type { BuildResult } from "../commands/build.types.js";

const PEER_MESSAGE =
  "This package exports a service, but package.json has no relkit under peerDependencies. Move relkit to peerDependencies, and keep it in devDependencies so the package's own relkit dev runs.";

/**
 * The build's failure without `relkit` as a peer dependency.
 * @param projectRoot - The package root.
 * @returns The failed result.
 */
export function peerFailure(projectRoot: string): BuildResult {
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

/**
 * The build's failure for members an importer could not reach: none has a source file.
 * @param projectRoot - The package root.
 * @param file - The service's `export.ts`.
 * @param names - The members without a file.
 * @returns The failed result.
 */
export function memberFailure(
  projectRoot: string,
  file: string,
  names: readonly string[],
): BuildResult {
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
