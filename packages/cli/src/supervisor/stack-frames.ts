/** Reads the files a stack names, and tells a file of the project from one of RelKit. */
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** One place in a source file. */
export interface StackFrame {
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

/** Whose code a file holds. Generated files are neither the project's own words nor RelKit's. */
export type FrameOwner = "project" | "relkit" | "generated" | "dependency";

/** Bun and Node write `at name (file:line:column)` or `at file:line:column`. */
const NAMED = /^\s*at .*\((.+):(\d+):(\d+)\)$/u;
const BARE = /^\s*at (?:async )?(.+):(\d+):(\d+)$/u;

/** Every published package of RelKit; a linked one keeps its name. */
const RELKIT_PACKAGE = /^(?:relkit|create-relkit|@relkit\/.+)$/u;

/**
 * Reads the frames of a stack that name a file.
 * @param stack - The stack of an error.
 * @returns The frames from the throwing one outward, without those inside the runtime.
 */
export function stackFrames(stack: string): readonly StackFrame[] {
  return stack.split("\n").flatMap((text) => {
    const [, path, line, column] = NAMED.exec(text) ?? BARE.exec(text) ?? [];
    const file = path === undefined ? undefined : filePath(path);

    return file === undefined ? [] : [{ file, line: Number(line), column: Number(column) }];
  });
}

/**
 * Creates the reader that names the owner of a file.
 * @param projectRoot - Root of the application.
 * @returns A reader that looks each folder up once.
 */
export function frameOwners(projectRoot: string): (file: string) => FrameOwner {
  const root = realPath(projectRoot);
  const names = new Map<string, string>();
  const packageName = (folder: string): string => {
    const known = names.get(folder);
    if (known !== undefined) {
      return known;
    }

    const parent = dirname(folder);
    const name = nameIn(folder) ?? (parent === folder ? "" : packageName(parent));
    names.set(folder, name);

    return name;
  };

  return (file) => {
    const inside = relative(root, file).split(sep);
    if (inside[0] !== ".." && !inside.includes("node_modules")) {
      return inside[0] === ".relkit" ? "generated" : "project";
    }

    return RELKIT_PACKAGE.test(packageName(dirname(file))) ? "relkit" : "dependency";
  };
}

/**
 * Drops the query of an import: RelKit adds one, so a changed file is read again.
 * @param path - The path or URL an error names.
 * @returns The path of the file.
 */
export function withoutQuery(path: string): string {
  return path.replace(/\?.*$/u, "");
}

/**
 * Resolves the links of a path, since a stack names the real file.
 * @param path - A path that may not exist.
 * @returns The real path, or the path itself.
 */
export function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

function filePath(path: string): string | undefined {
  if (path.startsWith("file://")) {
    return fileURLToPath(path);
  }

  return /^(?:\/|[A-Za-z]:[\\/])/u.test(path) ? withoutQuery(path) : undefined;
}

function nameIn(folder: string): string | undefined {
  try {
    const manifest: unknown = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));

    return typeof manifest === "object" &&
      manifest !== null &&
      "name" in manifest &&
      typeof manifest.name === "string"
      ? manifest.name
      : undefined;
  } catch {
    // Most folders have no manifest of their own.
    return undefined;
  }
}
