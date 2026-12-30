/** Says whose files a failed check is about: the project's, or those the running command wrote. */

import { Array } from "effect";
import { diagnosticDocsUrl } from "relkit/diagnostics/codes";
import type { Failure } from "relkit/diagnostics/failure";
import type { NestedFinding } from "./nested-result.js";

/** The next step when RelKit's own files fail: the user has nothing to fix. */
const REPORT =
  "This looks like a bug in RelKit, not a mistake in your project. Report it at https://github.com/rel-kit/relkit/issues/new with the command you ran and this message.";

/** The files a command wrote before the check. */
export interface WrittenFiles {
  /** Whether the command made this file. */
  readonly wrote: (file: string) => boolean;
  /** The file the command wrote a descriptor to, for a finding that names no file. */
  readonly fileOf?: (descriptorId: string) => string | undefined;
}

/** The errors of a check with the owner of each file. */
export interface OwnedFindings {
  /** Whether every error is about files the command wrote and nothing else. */
  readonly generated: boolean;
  readonly causes: readonly Failure[];
}

/**
 * Marks whose file each error is in. When every one is only about files the command wrote, the
 * advice of the errors gives way to one next step: to report the bug.
 * @param findings - The errors of the check.
 * @param files - The files the command wrote.
 * @param code - The code of the failure that wraps the errors, whose page the report links to.
 * @returns The errors as causes.
 */
export function ownedFindings(
  findings: readonly NestedFinding[],
  files: WrittenFiles,
  code: string,
): OwnedFindings {
  const causes = Array.map(findings, (finding) => owned(finding, files));
  const generated =
    Array.isReadonlyArrayNonEmpty(causes) &&
    Array.every(
      causes,
      ({ where, related = [] }) =>
        where?.owner === "command" && Array.every(related, ({ file }) => files.wrote(file)),
    );
  const docs = diagnosticDocsUrl(code);

  return {
    generated,
    causes: generated
      ? Array.map(causes, (cause) => ({
          ...cause,
          suggestion: REPORT,
          ...(docs === undefined ? {} : { docs }),
        }))
      : causes,
  };
}

function owned({ failure, descriptorId }: NestedFinding, files: WrittenFiles): Failure {
  const file = descriptorId === undefined ? undefined : files.fileOf?.(descriptorId);
  const where = failure.where ?? (file === undefined ? undefined : { file });

  return where === undefined
    ? failure
    : {
        ...failure,
        where: { ...where, owner: files.wrote(where.file) ? "command" : "project" },
      };
}
