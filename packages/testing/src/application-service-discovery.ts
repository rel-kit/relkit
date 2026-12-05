/** Finds native service declarations through the shared, syntax-only layout model. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { importSource, sourceFiles } from "./application-source-files.js";
import { discoverApplicationLayoutEffect } from "@relkit/cli/compiler";
import {
  isDescriptor,
  selectApplicationLayout,
  serviceSource,
  type DescriptorAny,
} from "relkit/contracts";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { nativeServiceError } from "./application-errors.js";

/**
 * Loads only evidenced boundaries, in deterministic order, without activating clients.
 * @param root - Project root containing authored sources.
 * @returns Native declarations; invalid layouts fail before evaluation.
 */
export const loadApplicationServices = Effect.fn("Testing.services.load")(
  function* (root: string) {
    const files = yield* Effect.try({
      try: () => sourceFiles(join(root, "src")).map((file) => `src/${file}`),
      catch: nativeServiceError,
    });
    const modules = yield* Effect.forEach(
      files,
      (fileName) =>
        Effect.tryPromise({
          try: () => readFile(join(root, fileName), "utf8"),
          catch: nativeServiceError,
        }).pipe(Effect.map((text) => ({ fileName, text }))),
      { concurrency: 4 },
    );
    const layout = yield* discoverApplicationLayoutEffect(modules, root);
    if (layout.issues.length > 0)
      return yield* Effect.fail(new Error(layout.issues.map((issue) => issue.message).join("\n")));
    const services: DescriptorAny[] = [];
    const evidence: { file: string; kind: string }[] = [];
    // Native test fixtures may re-export declarations; inspect their fixed boundaries only.
    for (const file of files.filter((file) => serviceSource(file)?.relative === "service.ts")) {
      const exports = yield* Effect.tryPromise({
        try: () => importSource(join(root, file)),
        catch: nativeServiceError,
      });
      const declarations = Object.values(exports).filter(isService);
      services.push(...declarations);
      evidence.push(...declarations.map(() => ({ file, kind: "service" })));
    }
    const selected = selectApplicationLayout(root, evidence);
    if (selected.issues.length > 0)
      return yield* Effect.fail(
        new Error(selected.issues.map((issue) => issue.message).join("\n")),
      );
    return services;
  },
  (effect) => observeExecution("testing", "services.load", effect),
);

/**
 * Checks branding before interpreting a loaded module value.
 * @typeParam Value - Inferred foreign module value.
 * @param value - A module export.
 * @returns Whether the export is a branded service declaration.
 */
function isService<Value>(value: Value): value is Value & DescriptorAny {
  return isDescriptor(value, "service");
}

/**
 * Selects the sole native declaration by its capability discriminator.
 * @typeParam Kind - Existing supported native capability.
 * @param services - Branded service declarations.
 * @param kind - Native capability to select.
 * @returns The native SDK declaration, or undefined; native activation validates its metadata.
 * @throws Error When more than one declaration owns the capability.
 */
export function soleNativeService<Kind extends "drizzle" | "better-auth">(
  services: readonly DescriptorAny[],
  kind: Kind,
): DescriptorAny | undefined {
  const matches = services.filter(
    (service) =>
      "capability" in service &&
      service.capability !== null &&
      typeof service.capability === "object" &&
      "kind" in service.capability &&
      // The Drizzle service's capability is `database` with `tables`, until it is removed.
      (kind === "drizzle"
        ? service.capability.kind === "database" && "tables" in service.capability
        : service.capability.kind === kind),
  );
  if (matches.length > 1) throw new Error(`Test application has multiple ${kind} services`);
  // Branding and capability choose the SDK boundary; activation checks hidden native metadata.
  return matches[0];
}
