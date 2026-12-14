/**
 * Names of descriptors (design D1 of name-based-authoring). A descriptor's word is its `id`, or its
 * file name without the kind suffix in camelCase; its name is `<service>.<word>`. A descriptor that
 * keeps an earlier dotted ID is named by that ID with every segment in camelCase, which is also the
 * path the browser client reaches it at, so names and client paths always agree.
 */
import type { DescriptorNameInput, DescriptorWordInput } from "./names.types.js";
export type { DescriptorNameInput, DescriptorWordInput } from "./names.types.js";

/**
 * Converts one kebab, snake or spaced segment to camelCase.
 * @param value - Identifier segment, such as `create-order`.
 * @returns The camelCase form (`createOrder`), or `route` for a segment with no letter or digit.
 * @example camelCaseSegment("rate-limits"); // "rateLimits"
 */
export function camelCaseSegment(value: string): string {
  const words = value.split(/[^A-Za-z0-9]+/).filter((word) => word !== "");
  const [first, ...rest] = words;
  if (first === undefined) return "route";
  const tail = rest.map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`).join("");
  return `${first.charAt(0).toLowerCase()}${first.slice(1)}${tail}`;
}

/**
 * Names a stored ID: every dot-separated segment in camelCase.
 * @param id - A stored ID such as `orders.rate-limits`.
 * @returns Its name, `orders.rateLimits`.
 * @example nameOfStoredId("orders.create-order"); // "orders.createOrder"
 */
export function nameOfStoredId(id: string): string {
  return id.split(".").map(camelCaseSegment).join(".");
}

/**
 * The word of a descriptor: its one-word `id`, else its file name without the kind suffix in camelCase.
 * @param input - The declared `id`, if any, and the descriptor's file name or path.
 * @returns The word; a dotted `id` gives its last segment in camelCase.
 * @example descriptorWord({ file: "functions/create-order.function.ts" }); // "createOrder"
 */
export function descriptorWord(input: DescriptorWordInput): string {
  if (input.id !== undefined) return camelCaseSegment(input.id.split(".").at(-1) ?? input.id);
  const base = input.file.split(/[\\/]/).at(-1) ?? input.file;
  return camelCaseSegment(base.split(".")[0] ?? base);
}

/**
 * The name of a descriptor: `<service>.<word>`, or its dotted `id` with every segment in camelCase.
 * @param input - The service, the declared `id`, if any, and the descriptor's file name or path.
 * @returns The name application code refers to the descriptor by.
 * @example descriptorName({ service: "orders", id: "orders.rate-limits", file: "rate-limits.cache.ts" }); // "orders.rateLimits"
 */
export function descriptorName(input: DescriptorNameInput): string {
  if (input.id?.includes(".") === true) return nameOfStoredId(input.id);
  return `${camelCaseSegment(input.service)}.${descriptorWord(input)}`;
}
