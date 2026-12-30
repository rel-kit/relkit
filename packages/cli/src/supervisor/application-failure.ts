/**
 * Describes an error of the application: its code, its file and its line. It runs in the server's
 * process, where the error is still an object, and only when the application failed.
 */
import { readFileSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  causeOf,
  createFailure,
  failureOf,
  systemFailure,
  type Failure,
  type FailureLocation,
} from "relkit/diagnostics/failure";
import { APP_START_FAILED } from "./application-failure-codes.js";
import {
  frameOwners,
  realPath,
  stackFrames,
  withoutQuery,
  type FrameOwner,
} from "./stack-frames.js";

/** A chain longer than this is a cycle or repeats itself. */
const DEEPEST_CAUSE = 8;

/** How Node words an import it could not resolve: the module, then the file that imports it. */
const UNRESOLVED =
  /^(?:Cannot find (?:module|package)|Package import specifier|Package subpath|Invalid module) (['"])(.+?)\1(?: is not .+)? imported from (.+)$/u;

/** What the runtimes add to an error of a module they could not load. */
interface ModuleError {
  readonly position?: { readonly file?: string; readonly line?: number; readonly column?: number };
  readonly specifier?: string;
  readonly referrer?: string;
}

/**
 * Describes what stopped the application.
 * @typeParam Thrown - The caught value, narrowed here.
 * @param thrown - The caught value.
 * @param projectRoot - Root of the application.
 * @returns The record. Only an error raised inside RelKit, without a file of the application on its
 *   stack and without a cause in the environment, is an internal one.
 */
export function applicationFailure<Thrown>(thrown: Thrown, projectRoot: string): Failure {
  if (thrown instanceof AggregateError && environmentFailure(thrown) === undefined) {
    const causes = thrown.errors.map((error) => applicationFailure(error, projectRoot));
    const [first, second] = causes;

    return first !== undefined && second === undefined
      ? first
      : createFailure({
          code: APP_START_FAILED,
          message: thrown.message === "" ? `${causes.length} errors were raised.` : thrown.message,
          causes,
        });
  }

  const ownerOf = frameOwners(projectRoot);
  const root = realPath(projectRoot);
  const where = locationOf(thrown, root, ownerOf);
  const known = failureOf(thrown) ?? environmentFailure(thrown);
  if (known !== undefined) {
    return known.where === undefined && where !== undefined
      ? createFailure({ ...known, where })
      : known;
  }

  const record = causeOf(
    thrown,
    where === undefined && thrownBy(thrown, ownerOf) === "relkit"
      ? "RELKIT_INTERNAL_ERROR"
      : APP_START_FAILED,
  );

  return createFailure({
    ...record,
    message: withoutName(record.message).replaceAll(`${root}${sep}`, ""),
    ...(where === undefined ? {} : { where }),
  });
}

/** Finds a failed system call behind an error: a driver wraps the refused connection. */
function environmentFailure<Thrown>(thrown: Thrown, depth = 0): Failure | undefined {
  if (depth > DEEPEST_CAUSE || !(thrown instanceof Error)) {
    return undefined;
  }

  return systemFailure(thrown) ?? environmentFailure(thrown.cause, depth + 1);
}

/** The place the runtime names, else the first one of the project, else one outside RelKit. */
function locationOf<Thrown>(
  thrown: Thrown,
  root: string,
  ownerOf: (file: string) => FrameOwner,
): FailureLocation | undefined {
  const module = moduleLocation(thrown);
  const importer = module === undefined ? "" : shownPath(root, module.file);
  // Bun can name the folder of the project as the importer, which is no place to look.
  if (module !== undefined && importer !== "") {
    return { ...module, file: importer };
  }

  const frames = stackFrames(stackOf(thrown)).map((frame) => ({
    frame,
    owner: ownerOf(frame.file),
  }));
  const chosen =
    frames.find(({ owner }) => owner === "project") ??
    frames.find(({ owner }) => owner === "dependency");

  return chosen === undefined
    ? undefined
    : { ...chosen.frame, file: shownPath(root, chosen.frame.file) };
}

/** Names a file of the project from its root, and any other file, such as a linked package, in full. */
function shownPath(root: string, file: string): string {
  const path = relative(root, file);

  return path.startsWith("..") ? file : path;
}

/** The place a module error names, without the query of the import. */
function moduleLocation<Thrown>(thrown: Thrown): FailureLocation | undefined {
  const named = namedLocation(thrown);

  return named === undefined ? undefined : { ...named, file: withoutQuery(named.file) };
}

function namedLocation<Thrown>(thrown: Thrown): FailureLocation | undefined {
  if (typeof thrown !== "object" || thrown === null) {
    return undefined;
  }

  // Bun gives the place of a syntax error, and the importing file of a missing module.
  const { position, specifier, referrer }: ModuleError = thrown;
  if (position?.file !== undefined && position.line !== undefined) {
    return {
      file: position.file,
      line: position.line,
      ...(position.column === undefined ? {} : { column: position.column }),
    };
  } else if (referrer !== undefined && specifier !== undefined) {
    return importLocation(referrer, specifier);
  }

  // Bun names the module that lacks an export, and Node the file that imports it.
  const [, incomplete] =
    /^Export named .+ not found in module '(.+)'\.$/u.exec(messageOf(thrown)) ?? [];
  if (incomplete !== undefined) {
    return { file: incomplete };
  }

  // Node writes the place of a syntax error above the stack, and that of a missing module in words.
  const [head = ""] = stackOf(thrown).split("\n");
  const [, file, line] = /^((?:file:\/\/|\/|[A-Za-z]:[\\/]).+):(\d+)$/u.exec(head) ?? [];
  if (file !== undefined) {
    return { file: file.startsWith("file://") ? fileURLToPath(file) : file, line: Number(line) };
  }

  const [, , missing, importer] = UNRESOLVED.exec(messageOf(thrown)) ?? [];

  return missing === undefined || importer === undefined
    ? undefined
    : importLocation(importer, missing);
}

/** Finds the line that imports a module; Node names a relative one by its whole path. */
function importLocation(importer: string, specifier: string): FailureLocation {
  const file = withoutQuery(importer);
  const name = specifier.slice(specifier.lastIndexOf("/") + 1).replace(/\.[cm]?[jt]sx?$/u, "");
  const lines = readLines(file);
  const line = lines.findIndex(
    (text) => /\b(?:import|from|require)\b/u.test(text) && text.includes(name),
  );

  return line === -1 ? { file } : { file, line: line + 1 };
}

function readLines(file: string): readonly string[] {
  try {
    return readFileSync(file, "utf8").split("\n");
  } catch {
    // The file is still named without the line.
    return [];
  }
}

function thrownBy<Thrown>(
  thrown: Thrown,
  ownerOf: (file: string) => FrameOwner,
): FrameOwner | undefined {
  const [frame] = stackFrames(stackOf(thrown));

  return frame === undefined ? undefined : ownerOf(frame.file);
}

function stackOf<Thrown>(thrown: Thrown): string {
  return thrown instanceof Error ? (thrown.stack ?? "") : "";
}

function messageOf<Thrown>(thrown: Thrown): string {
  return thrown instanceof Error ? thrown.message : "";
}

/** Bun's module errors are not always an `Error`, so their words start with their class. */
function withoutName(message: string): string {
  return message.replace(/^(?:BuildMessage|ResolveMessage): /u, "");
}
