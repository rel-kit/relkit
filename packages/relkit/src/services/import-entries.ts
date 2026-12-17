/**
 * The entries an import's instances run on (design D11, Labs): the import's entry for a member's
 * kind or label, else the application's single or `default` entry; never the package's own label.
 */
import { isRecord } from "./import-names.js";

/**
 * Sets the entry of an instance: the import's entry for the kind or the label; without one the
 * application's single or `default` entry serves it, never the package's own label.
 * @param options - The instance's options, changed in place.
 * @param key - The member kind's entry key, if it has one.
 * @param authored - The member's own options.
 * @param given - The import's entries.
 * @experimental
 */
export function withEntry(
  options: Record<string, unknown>,
  key: string | undefined,
  authored: Readonly<Record<string, unknown>>,
  given: Readonly<Record<string, unknown>>,
): void {
  if (key === undefined) return;
  const entry = entryOf(given[key], authored["connection"]);
  if (entry === undefined) delete options["connection"];
  else options["connection"] = entry;
}

/**
 * Sets an agent's model entry. A model name, beside `connection` or in the earlier `entry:model`
 * selector, belongs to the package's provider, so the instance keeps none: it runs on the import's
 * `model` entry, else on the application's single or `default` entry, with that entry's model. An
 * agent whose adapter holds its own model names no entry and is left as it is.
 * @param options - The instance's options, changed in place.
 * @param authored - The agent's own options.
 * @param given - The import's entries.
 * @experimental
 */
export function withAgentEntry(
  options: Record<string, unknown>,
  authored: Readonly<Record<string, unknown>>,
  given: Readonly<Record<string, unknown>>,
): void {
  const runtime = authored["runtime"] as { readonly options?: { readonly model?: unknown } };
  if (runtime?.options?.model !== undefined) return;
  const selector = authored["model"];
  const label =
    authored["connection"] ?? (typeof selector === "string" ? selector.split(":")[0] : undefined);
  delete options["model"];
  const entry = entryOf(given["model"], label);
  if (entry === undefined) delete options["connection"];
  else options["connection"] = entry;
}

/** The entry the import names for a member: one for its kind, or one for its label (design D11). */
function entryOf(given: unknown, connection: unknown): string | undefined {
  if (typeof given === "string") return given;
  if (!isRecord(given)) return undefined;
  const entry = given[typeof connection === "string" ? connection : "default"];
  return typeof entry === "string" ? entry : undefined;
}
