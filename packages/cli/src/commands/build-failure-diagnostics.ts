/** Turns the error that stopped a build into findings of the build result. */
import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import type { Failure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";

const CODE = "RELKIT_BUILD_FAILED";

/** The folder a build is assembled in, which is removed when it fails. */
const STAGE = ".relkit-build-";

/**
 * Describes the error that stopped a build.
 * @param error - The caught error.
 * @param projectRoot - Absolute project root.
 * @returns One finding for each error the bundler located, else one finding with the error as its
 *   cause.
 */
export function buildFailureDiagnostics(
  error: unknown,
  projectRoot: string,
): readonly Diagnostic[] {
  const record = recordOf(error, CODE);
  const { causes = [] } = record;
  const bundled = causes.every(({ code, where }) => code === CODE && where?.line !== undefined);
  if (record.code === CODE && causes.length > 0 && bundled) {
    return causes.map((cause) => located(cause, projectRoot));
  }

  return [
    createDiagnostic({ code: CODE, severity: "error", message: record.message, causes: [record] }),
  ];
}

/** A file outside the project has no portable path, so the message names it. */
function located({ message, where }: Failure, projectRoot: string): Diagnostic {
  const { file = "", line = 1, column = 1 } = where ?? {};
  const inside = [projectRoot, realpathSync(projectRoot)]
    .map((root) => relative(root, resolve(root, file)))
    .find((path) => path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));

  return createDiagnostic({
    code: CODE,
    severity: "error",
    ...(inside === undefined
      ? { message: `${message} (${file}:${line}:${column})` }
      : {
          message,
          file: inside,
          line,
          column,
          ...(inside.includes(STAGE) ? { owner: "command" as const } : {}),
        }),
  });
}
