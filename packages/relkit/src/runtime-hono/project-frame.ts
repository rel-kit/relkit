/** Finds the first line of the project on a stack, without the file system. */

/** One place in a file of the project. */
export interface ProjectFrame {
  /** Path from the root of the project. */
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

/** Bun and Node write `at name (file:line:column)` or `at file:line:column`. */
const NAMED = /^\s*at [^(]*\((.+):(\d+):(\d+)\)$/u;
const BARE = /^\s*at (?:async )?(.+):(\d+):(\d+)$/u;

/** Installed packages, and what RelKit generated. */
const NOT_WRITTEN_HERE = /(?:^|\/)node_modules\/|^\.relkit\//u;

/**
 * Finds where the project's own code was when an error was made.
 * @param stack - The stack of the error.
 * @param projectRoot - Absolute root of the project.
 * @returns The place, or undefined when no line of the stack is the project's.
 */
export function projectFrame(stack: string, projectRoot: string): ProjectFrame | undefined {
  const root = `${withSlashes(projectRoot).replace(/\/$/u, "")}/`;
  for (const text of stack.split("\n")) {
    const [, place, line, column] = NAMED.exec(text) ?? BARE.exec(text) ?? [];
    const path = place === undefined ? "" : filePath(place);
    const file = path.startsWith(root) ? path.slice(root.length) : undefined;
    if (file !== undefined && !NOT_WRITTEN_HERE.test(file)) {
      return { file, line: Number(line), column: Number(column) };
    }
  }

  return undefined;
}

/** A module's URL as a path; on Windows it is `/C:/app/a.ts`. */
function filePath(place: string): string {
  if (!place.startsWith("file://")) {
    return withSlashes(place);
  }

  return decoded(URL.canParse(place) ? new URL(place).pathname : "").replace(
    /^\/(?=[A-Za-z]:)/u,
    "",
  );
}

/** A path can hold a `%` that encodes nothing. */
function decoded(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function withSlashes(path: string): string {
  return path.replaceAll("\\", "/");
}
