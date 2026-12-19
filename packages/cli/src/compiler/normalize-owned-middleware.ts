/**
 * Checks middleware a service owns and its mounts by name (design D16, Labs). Middleware without a
 * path belongs in a service's `middleware/` folder and in that service's `middleware` list; a
 * middleware file mounts it at a path by its name, which must name owned middleware. The checks read
 * normalized descriptors only and append diagnostics to the normalization work; the graph reads
 * `ownedMiddlewareId` to record which owned middleware a mount runs.
 */
import { nameOfStoredId, serviceSource } from "relkit/contracts";
import { isImportedMember } from "./imported-members.js";
import { add } from "./normalize-pass-utils.js";
import {
  NORMALIZE_CODES,
  type NormalizationWork,
  type NormalizedDescriptor,
} from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/** Codes of middleware without a path outside a service's folder, and of owned middleware no list names. */
export const OWNED_MIDDLEWARE_CODES = Object.freeze({
  pathRequired: "RELKIT_MIDDLEWARE_PATH_REQUIRED",
  notListed: "RELKIT_MIDDLEWARE_NOT_LISTED",
});

/** The evaluated value of a descriptor, or an empty record. */
const valueOf = (descriptor: NormalizedDescriptor): Readonly<Record<string, unknown>> =>
  isRecord(descriptor.value) ? descriptor.value : {};

/**
 * Whether a descriptor is middleware defined without a path or a mounted name.
 * @param descriptor - A normalized descriptor.
 * @returns True for the form a service owns.
 */
export function isOwnedMiddleware(descriptor: NormalizedDescriptor): boolean {
  const value = valueOf(descriptor);
  return descriptor.kind === "middleware" && value.path === undefined && value.target === undefined;
}

/**
 * Whether a source file is in a service's `middleware/` folder.
 * @param file - Project-relative source path.
 * @returns True for `src/services/<name>/middleware/…` and the flat `src/<name>/middleware/…`.
 */
function inServiceMiddlewareFolder(file: string): boolean {
  return serviceSource(file.replaceAll("\\", "/"))?.relative.startsWith("middleware/") === true;
}

/**
 * Reports middleware without a path outside a service's `middleware/` folder; an import's own
 * middleware is exempt, since its file is the package's.
 * @param work - Normalization state receiving the diagnostic.
 * @param descriptor - A middleware descriptor of the form a service owns.
 */
export function checkOwnedMiddlewareSource(
  work: NormalizationWork,
  descriptor: NormalizedDescriptor,
): void {
  if (inServiceMiddlewareFolder(descriptor.source.file)) return;
  // Its file is the package's `service.ts`, not a `middleware/` folder.
  if (isImportedMember(descriptor.kind, descriptor.reference)) return;
  add(
    work,
    descriptor,
    OWNED_MIDDLEWARE_CODES.pathRequired,
    "This middleware has no path, and only middleware in a service's middleware/ folder can leave it out.",
    "error",
    undefined,
    'Move it to src/services/<service>/middleware/ and add it to that service\'s middleware list, or give it a path, as in defineMiddleware("/orders/*", { handler }).',
  );
}

/**
 * The owned middleware a name refers to.
 * @param work - Normalization state holding the resolved descriptors.
 * @param name - A name such as `posthog.track`.
 * @returns Its descriptor, or undefined when no service owns middleware of that name.
 */
function ownedMiddlewareNamed(
  work: Pick<NormalizationWork, "descriptors">,
  name: unknown,
): NormalizedDescriptor | undefined {
  if (typeof name !== "string") return undefined;
  return work.descriptors.find(
    (descriptor) =>
      isOwnedMiddleware(descriptor) &&
      !descriptor.id.startsWith("unbound.") &&
      nameOfStoredId(descriptor.id) === name,
  );
}

/**
 * The stored ID of the owned middleware a mount names.
 * @param work - Normalization state holding the resolved descriptors.
 * @param descriptor - A middleware descriptor.
 * @returns The target's stored ID; undefined for other middleware or an unknown name.
 */
export function ownedMiddlewareId(
  work: Pick<NormalizationWork, "descriptors">,
  descriptor: NormalizedDescriptor,
): string | undefined {
  return ownedMiddlewareNamed(work, valueOf(descriptor).target)?.id;
}

/**
 * Reports mounts whose name no owned middleware has, and owned middleware its service does not list.
 * @param work - Normalization state with resolved IDs and service owners.
 * @param services - The service descriptor of each service name.
 */
export function checkOwnedMiddleware(
  work: NormalizationWork,
  services: ReadonlyMap<string, NormalizedDescriptor>,
): void {
  for (const descriptor of work.descriptors) {
    if (descriptor.kind !== "middleware") continue;
    const target = valueOf(descriptor).target;
    if (typeof target === "string" && ownedMiddlewareNamed(work, target) === undefined)
      add(
        work,
        descriptor,
        NORMALIZE_CODES.missingTarget,
        `This file mounts "${target}", and no service owns middleware with that name.`,
        "error",
        undefined,
        'Mount a name from a service\'s middleware list in defineService, such as "posthog.track".',
      );
    if (!isOwnedMiddleware(descriptor) || !inServiceMiddlewareFolder(descriptor.source.file))
      continue;
    const service =
      descriptor.domainId === undefined ? undefined : services.get(descriptor.domainId);
    const listed = service === undefined ? undefined : valueOf(service).middleware;
    const name = nameOfStoredId(descriptor.id);
    if (Array.isArray(listed) && listed.includes(name)) continue;
    add(
      work,
      descriptor,
      OWNED_MIDDLEWARE_CODES.notListed,
      `Middleware ${name} is in its service's middleware/ folder, and the middleware list of defineService does not name it.`,
      "error",
      service,
      `Add "${name}" to the middleware list of defineService; it can stay unmounted.`,
    );
  }
}
