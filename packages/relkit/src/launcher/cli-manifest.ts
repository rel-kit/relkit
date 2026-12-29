/** Reads the fields of foreign package manifests that select the project CLI. */

import type { CliManifest } from "./index.types.js";

/** Reads only explicit string dependency declarations from foreign project metadata.
 * @typeParam Value - Original parsed JSON value narrowed before field access.
 * @param value - Parsed project manifest.
 * @returns Whether either supported dependency section declares the project CLI.
 */
export function declaresProjectCli<Value>(value: Value): boolean {
  if (value === null || typeof value !== "object") return false;
  return (
    ("dependencies" in value && declaresCli(value.dependencies)) ||
    ("devDependencies" in value && declaresCli(value.devDependencies))
  );
}

/** Narrows one foreign dependency section before accepting a CLI declaration.
 * @typeParam Value - Original dependency field value.
 * @param value - Candidate dependencies or devDependencies field.
 * @returns Whether the field contains an explicit string CLI dependency.
 */
function declaresCli<Value>(value: Value): boolean {
  return (
    value !== null &&
    typeof value === "object" &&
    "@relkit/cli" in value &&
    typeof value["@relkit/cli"] === "string"
  );
}

/** Decodes the concrete fields used to validate a selected native CLI package.
 * @typeParam Value - Original parsed JSON value narrowed before field access.
 * @param value - Installed package manifest value.
 * @returns Checked fields; missing fields retain the existing identity diagnostics.
 */
export function decodeCliManifest<Value>(value: Value): CliManifest {
  if (value === null || typeof value !== "object") return {};
  let executable: string | undefined;
  if (
    "bin" in value &&
    value.bin !== null &&
    typeof value.bin === "object" &&
    "relkit" in value.bin &&
    typeof value.bin.relkit === "string"
  )
    executable = value.bin.relkit;
  return {
    ...("name" in value && typeof value.name === "string" ? { name: value.name } : {}),
    ...("version" in value && typeof value.version === "string" ? { version: value.version } : {}),
    ...(executable === undefined ? {} : { bin: { relkit: executable } }),
  };
}
