/** Parses callable, event and service add requests using the existing finite validators. */

import type { AddRequest, AddRequestBase, ServiceInclude } from "create-relkit/add-types";
import {
  choice,
  many,
  one,
  optional,
  requiredPart,
  usage,
  requiredName,
  type ParsedAddArguments,
} from "./add-options-parser.js";
const DELIVERIES = ["transient", "durable"] as const;
/** The flags of an import (Labs), which `scaffold-command.ts` sends to `imports/` before this parser. */
const IMPORT_FLAGS = [
  ...["from", "all", "update", "adopt-tables", "database", "cache", "storage", "jobs", "events"],
  ...["email", "model", "prop", "middleware", "routes", "no-middleware", "no-routes", "yes"],
] as const;
const EXECUTIONS = ["durable", "retryable"] as const;

export function domainRequest(
  parsed: ParsedAddArguments,
  common: AddRequestBase,
): AddRequest | undefined {
  const values = parsed.values;
  switch (parsed.kind) {
    case "service": {
      const include = many(values, "include").map(serviceInclude);
      if (parsed.flags.has("full") && include.length > 0)
        usage("--full and --include are exclusive.");
      const importing = IMPORT_FLAGS.find(
        (flag) => parsed.flags.has(flag) || parsed.values.has(flag),
      );
      if (importing !== undefined)
        usage(
          `--${importing} imports a package's export: run relkit add service <name> --from <package>.`,
        );
      const exported = parsed.flags.has("export");
      if (exported && (parsed.flags.has("full") || include.length > 0))
        usage("--export cannot be combined with --full or --include.");
      return {
        ...common,
        kind: "service",
        name: requiredName(parsed),
        full: parsed.flags.has("full"),
        include,
        ...(exported ? { export: true as const } : {}),
      };
    }
    case "function":
      return {
        ...common,
        kind: "function",
        name: requiredName(parsed),
        internal: parsed.flags.has("internal"),
      };
    case "error":
      return { ...common, kind: "error", name: requiredName(parsed) };
    case "event":
      return {
        ...common,
        kind: "event",
        name: requiredName(parsed),
        internal: parsed.flags.has("internal"),
        ...optional("profile", one(values, "profile")),
      };
  }
}

export function executionRequest(
  parsed: ParsedAddArguments,
  common: AddRequestBase,
): AddRequest | undefined {
  const values = parsed.values;
  switch (parsed.kind) {
    case "event-function":
      return {
        ...common,
        kind: "event-function",
        name: requiredName(parsed),
        event: requiredPart(parsed, one(values, "event"), "--event is required."),
        delivery: choice(one(values, "delivery"), "delivery", DELIVERIES, "durable")!,
        ...optional("profile", one(values, "profile")),
      };
    case "task":
      return {
        ...common,
        kind: "task",
        name: requiredName(parsed),
        version: one(values, "version") ?? "1",
        execution: choice(one(values, "execution"), "execution", EXECUTIONS, "durable")!,
      };
    case "job":
      return {
        ...common,
        kind: "job",
        name: requiredName(parsed),
        target: requiredPart(parsed, one(values, "target"), "--target is required."),
        ...optional("profile", one(values, "profile")),
      };
  }
}

/**
 * Rejects artifact kinds that cannot be included in a service scaffold.
 * @param value - Requested artifact kind.
 * @returns The supported service include; excluded kinds raise a usage error.
 */
function serviceInclude(value: string): ServiceInclude {
  const excluded = new Set([
    ...["service", "database", "auth", "inspector", "jobs", "events"],
    ...["middleware", "transform", "notification"],
  ]);
  if (excluded.has(value)) usage(`Unsupported service include: ${value}`);
  return value as ServiceInclude;
}
