/**
 * Tells an error of the project from one of RelKit when nothing caught it: the CLI imports
 * `relkit.config.ts` itself, so a timer or a promise of the project can fail in this process.
 */
import { resolve } from "node:path";
import { applicationFailure } from "./application-failure.js";
import { APP_START_FAILED } from "./application-failure-codes.js";
import { frameOwners, realPath, stackFrames } from "./stack-frames.js";
import {
  causeOf,
  createFailure,
  type Failure,
  type FailureLocation,
} from "relkit/diagnostics/failure";

/** The code of an error a file of the project raised and nothing caught. */
const UNCAUGHT = "RELKIT_EVALUATOR_UNCAUGHT";
const FIX = "Handle the error in that file, or move the work into a handler.";

/**
 * Describes an uncaught error that a file of the project raised.
 * @typeParam Thrown - The uncaught value, narrowed here.
 * @param thrown - The uncaught value.
 * @param projectRoot - Root of the application.
 * @returns The record with the file and line, or undefined when RelKit raised it or the
 *   stack names neither.
 */
export function projectError<Thrown>(thrown: Thrown, projectRoot: string): Failure | undefined {
  // RelKit throws nothing but errors, so any other value comes from the project.
  if (!(thrown instanceof Error)) {
    return createFailure(causeOf(thrown, UNCAUGHT));
  }

  const ownerOf = frameOwners(projectRoot);
  const owner = stackFrames(thrown.stack ?? "")
    .map(({ file }) => ownerOf(file))
    .find((name) => name === "project" || name === "relkit");
  const failure = applicationFailure(thrown, projectRoot);
  // A module that cannot be found has no frames, but names the file that imports it.
  const imported = owner === undefined && inProject(failure.where, projectRoot);
  if (owner !== "project" && !imported) {
    return undefined;
  }

  // An error with a code of its own, such as a refused connection, keeps it.
  return failure.code === APP_START_FAILED
    ? createFailure({ ...failure, code: UNCAUGHT, fix: { text: FIX } })
    : failure;
}

/**
 * Tells whether a place is in a file of the project.
 * @param where - The place, with a file named from the root of the project.
 * @param projectRoot - Root of the application, which may be a link.
 * @returns False for a dependency, a generated file, a file outside the project and no place.
 */
export function inProject(where: FailureLocation | undefined, projectRoot: string): boolean {
  return (
    where !== undefined &&
    frameOwners(projectRoot)(resolve(realPath(projectRoot), where.file)) === "project"
  );
}
