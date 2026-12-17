/**
 * The environment variables an exported service reads by name (design D3, Labs), found the way the
 * check finds them: every `context.env.<NAME>` read in the service folder's files, tests left out.
 */
import { join } from "node:path";
import { Effect } from "effect";
import ts from "../typescript-parser.js";
import { envReads } from "../compiler/check-probes/export-env-reads.js";
import { CliFileSystem } from "../services/filesystem.service.js";

/**
 * Reads a service folder for the variables its handlers read.
 * @param projectRoot - Absolute project root.
 * @param name - The service folder's name.
 * @returns The variable names.
 */
export const serviceVariablesEffect = Effect.fn("Library.variables")(function* (
  projectRoot: string,
  name: string,
) {
  const files = yield* CliFileSystem;
  const names = new Set<string>();
  const sources = (yield* files.files(projectRoot, [`src/services/${name}/**/*.ts`])).filter(
    (file) => !/\.(?:test|spec)\.ts$/u.test(file),
  );
  for (const file of sources) {
    const text = yield* files.readText(join(projectRoot, file));
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    for (const read of envReads(source).named) names.add(read.name);
  }

  return names as ReadonlySet<string>;
});
