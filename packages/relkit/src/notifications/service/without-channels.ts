/** The service's functions for an application that turned the live channel off. */
import { keptDefinitionOf } from "../../invocation/kept-definition.js";

/**
 * Defines the function of a module again without the channels it lists, since a function may only
 * list what its application has.
 * @param module - A module of `functions.ts`, which exports one function.
 * @returns The module with that function in its place.
 */
export function withoutChannels(
  module: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(module).map(([word, value]) => {
      const kept =
        typeof value === "object" && value !== null ? keptDefinitionOf(value) : undefined;
      if (kept?.options["dependencies"] === undefined) return [word, value];
      const { channels: _, ...dependencies } = kept.options["dependencies"] as {
        readonly channels?: unknown;
      };
      return [word, kept.define({ ...kept.options, dependencies } as never)];
    }),
  );
}
