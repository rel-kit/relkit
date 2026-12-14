/**
 * The names a scaffold writes where one descriptor refers to another (design D1, D10): the service
 * and the word, each in camelCase, as `orders.createOrder`. A name needs no import of the file.
 */
import { camelCaseSegment, nameOfStoredId } from "relkit/contracts";
import type { NormalizedArtifactName } from "./add-name.js";

/**
 * The name of a descriptor of a service.
 * @param domain - The owning service.
 * @param artifact - The descriptor's stored ID, if known, and its binding.
 * @returns A dotted ID as its name, else the service and the one-word ID or the binding.
 */
export function referenceName(
  domain: NormalizedArtifactName,
  artifact: { readonly id?: string | undefined; readonly binding: string },
): string {
  if (artifact.id?.includes(".") === true) return nameOfStoredId(artifact.id);
  return `${domain.identifier}.${camelCaseSegment(artifact.id ?? artifact.binding)}`;
}
