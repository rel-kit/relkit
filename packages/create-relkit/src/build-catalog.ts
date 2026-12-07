import manifest from "../package.json" with { type: "json" };
import { ADD_FAILURE_CODES, AddScaffoldError } from "./add-types.js";

/**
 * Reads a concrete dependency version materialized into this package at build time.
 * @param name - External package name declared in the central build catalog.
 * @returns Its release-supported version without requiring the repository root at runtime.
 */
export function buildCatalogDependency(name: string): string {
  return concreteVersion(record(buildCatalog().dependencies)[name], name);
}

/** Reads a selected provider's own version independently of the application API version. */
export function buildCatalogProvider(name: string): string {
  return concreteVersion(record(record(record(manifest).relkit).providerVersions)[name], name);
}

function concreteVersion(version: unknown, name: string): string {
  if (
    typeof version !== "string" ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(version)
  ) {
    invalid(`The generator build catalog has no concrete version for ${name}.`);
  }
  return version;
}

/**
 * Reads portable build metadata while preserving unrelated package metadata.
 * @returns The validated object boundary; individual consumers validate their required fields.
 */
function buildCatalog(): Record<string, unknown> {
  return record(record(record(manifest).relkit).buildCatalog);
}

/**
 * Reads an object-valued metadata field with an empty fallback.
 * @param value - Unknown metadata field.
 * @returns The object, or an empty record when the field is not object-valued.
 */
function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

/**
 * Narrows an unknown value to a non-null object excluding arrays.
 * @param value - Unknown value at the object boundary.
 * @returns Whether the value is a non-null, non-array object.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Rejects missing or inconsistent portable build metadata.
 * @param message - User-facing diagnostic or prompt text.
 * @returns No value; throws the canonical invalid-project AddScaffoldError.
 */
function invalid(message: string): never {
  throw new AddScaffoldError(ADD_FAILURE_CODES.invalidProject, message);
}
