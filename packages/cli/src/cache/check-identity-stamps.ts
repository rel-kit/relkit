/**
 * Stamps of code the project does not own: file names, sizes and modification times. The one
 * place the cache trusts stamps (design D4), for a package linked from outside the package store
 * and for a RelKit package run from its sources without a `build-id`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { Array, Option, Order, Schema } from "effect";
import { sha256Lines } from "./cache-hash.js";

/** The fields of a package manifest the identity reads. */
const manifestSchema = Schema.Struct({
  version: Schema.optionalKey(Schema.String),
  files: Schema.optionalKey(Schema.Array(Schema.String)),
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  devDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  optionalDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  peerDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
});
type Manifest = typeof manifestSchema.Type;

/** Parses JSON text, or none. */
const parseJson = Option.liftThrowable((text: string): unknown => JSON.parse(text));

/**
 * Reads the fields of a package manifest the identity uses.
 * @param path - Absolute `package.json` path.
 * @returns Its fields; an absent or malformed manifest reads as empty, which only stamps more.
 */
export function readManifest(path: string): Manifest {
  if (!existsSync(path)) return {};
  return parseJson(readFileSync(path, "utf8")).pipe(
    Option.flatMap(Schema.decodeUnknownOption(manifestSchema)),
    Option.getOrElse((): Manifest => ({})),
  );
}

/** Directories a stamp never enters. */
const UNSTAMPED = new Set(["node_modules", ".git", ".turbo"]);

/**
 * Stamps what a linked package publishes: its manifest and the entries of its `files` field, or
 * the whole directory when it has none.
 * @param directory - Real package directory.
 * @returns A digest of the stamps.
 */
export function stampPackage(directory: string): string {
  const manifestPath = join(directory, "package.json");
  if (!existsSync(manifestPath)) return stampDirectory(directory);
  const { files } = readManifest(manifestPath);
  // A glob or a negation is not a path: stamping it would stamp nothing.
  if (files === undefined || files.some((entry) => /[*?[\]{}!]/u.test(entry)))
    return stampDirectory(directory);
  return sha256Lines([
    `package.json ${statSync(manifestPath).mtimeMs}`,
    ...files.map((entry) => `${entry} ${stampDirectory(join(directory, entry))}`),
  ]);
}

/**
 * Stamps a directory: names, sizes and modification times of its files.
 * @param root - Directory to stamp.
 * @returns A digest, or `absent` when the directory does not exist.
 */
export function stampDirectory(root: string): string {
  if (!existsSync(root)) return "absent";
  const top = statSync(root);
  if (top.isFile()) return `${top.size} ${top.mtimeMs}`;
  const lines: string[] = [];
  const visit = (directory: string, prefix: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (UNSTAMPED.has(entry.name)) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path, `${prefix}${entry.name}/`);
      else if (entry.isFile()) {
        const stats = statSync(path);
        lines.push(`${prefix}${entry.name} ${stats.size} ${stats.mtimeMs}`);
      }
    }
  };
  visit(root, "");
  return sha256Lines(Array.sort(lines, Order.String));
}
