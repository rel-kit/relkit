/**
 * Help, completion and reference metadata of the import flags of `relkit add service` (design D23,
 * Labs): `--from` imports an installed package's export, and the other flags answer, headless, what
 * the import would otherwise ask. `cli-help-add.ts` adds them to the service command.
 */
import { option } from "./cli-help-builders.js";

/** A requirement flag: the entry the import uses for one kind. */
const entry = (name: string, kind: string) =>
  option(name, "string", `Labs, with --from: the ${kind} entry the import uses`);

/**
 * The service command's `--export`: a value with `--from`, an on/off flag without it.
 * @experimental
 */
export const exportOption = option(
  "export",
  "string",
  "Labs: with --from, the export to import; without --from, create an exported service and re-export it from src/index.ts (exclusive with --full and --include)",
);

/**
 * The import flags of `relkit add service`.
 * @experimental
 */
export const importOptions = [
  option("from", "string", "Labs: import an export of this installed package"),
  option("all", "boolean", "Labs, with --from: import every export into a folder named after it"),
  option(
    "update",
    "boolean",
    "Labs, with --from: bring an existing import up to date after an upgrade",
  ),
  option(
    "adopt-tables",
    "boolean",
    "Labs, with --from: rename existing tables with the unprefixed names instead of creating new ones",
  ),
  entry("database", "database"),
  entry("cache", "cache"),
  entry("storage", "storage"),
  entry("jobs", "jobs"),
  entry("events", "events"),
  entry("email", "email"),
  entry("model", "model"),
  option(
    "prop",
    "key=value",
    "Labs, with --from: a prop of the import; repeatable",
    [],
    undefined,
    true,
  ),
  option(
    "middleware",
    "string",
    "Labs, with --from: mount a suggested middleware, as <word> or <word>=<path>; repeatable",
    [],
    undefined,
    true,
  ),
  option(
    "routes",
    "string",
    "Labs, with --from: write the suggested routes, under /<prefix> if given (default: /<name>)",
  ),
  option("no-middleware", "boolean", "Labs, with --from: mount no suggested middleware"),
  option("no-routes", "boolean", "Labs, with --from: write no suggested routes"),
  option("yes", "boolean", "Labs, with --from: mount every suggestion at its default"),
] as const;
